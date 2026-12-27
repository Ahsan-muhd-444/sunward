import { describe, expect, it } from 'vitest';
import { SECTORS } from '@/content/sectors';
import { BOSS_PHASES } from '@/game/hud';
import { idleInput } from '@/sim/bot';
import { startBoss } from '@/sim/boss';
import { damagePart } from '@/sim/bossKit';
import { ARENA, BOSS_INTRO_TIME, LIMITS } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { Boss, BossId, DifficultyId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps, type RunOptions } from '../helpers';

const BOSSES = Object.values(SECTORS).map((s) => s.boss);
const SECTOR_OF = Object.fromEntries(Object.values(SECTORS).map((s) => [s.boss, s.id]));

const safe = (w: World): ReturnType<typeof idleInput> => {
  w.player.invuln = 1;
  return idleInput();
};

/** A fight right after the entrance. */
const fight = (id: BossId, o: RunOptions = {}): { w: World; b: Boss; events: SimEvent[] } => {
  const w = emptyRun({ sector: SECTOR_OF[id], ...o });
  startBoss(w, id);
  const events = steps(w, BOSS_INTRO_TIME + 0.05, safe);
  return { w, b: w.boss!, events };
};

/** Shoots at every open part, `dps` spread over all of them, until the boss is down. */
const beat = (w: World, dps: number, limit = 200, each: (w: World) => void = () => {}): SimEvent[] => {
  const events: SimEvent[] = [];
  for (let t = 0; t < limit && w.boss; t += 1 / 120) {
    events.push(...steps(w, 1 / 120, safe));
    const b = w.boss;
    each(w);
    if (!b || b.state !== 'fight') continue;
    const open = b.parts.filter((p) => p.state === 'open');
    for (const p of open) damagePart(w, b, p, dps / 120 / open.length);
    events.push(...w.drainEvents());
  }
  return events;
};

describe.each(BOSSES)('%s', (id) => {
  it('has an entrance in which nobody can be hurt', () => {
    const w = emptyRun({ sector: SECTOR_OF[id] });
    w.spawnEnemy('hornet', 0, -30);
    w.shootHostile('orb', 0, -20, Math.PI, 10);
    startBoss(w, id);
    expect(w.phase).toBe('boss');
    const b = w.boss!;
    const { hp } = b;
    let fired = 0;
    steps(w, BOSS_INTRO_TIME - 0.1, () => {
      fired += w.hostile.count;
      for (const p of b.parts) damagePart(w, b, p, 100);
      return { ...idleInput(), fire: true };
    });
    expect(b.state).toBe('intro');
    expect(b.hp).toBe(hp);
    expect(fired).toBe(0);
    expect(w.enemies.count).toBe(0);
    expect(w.player.shield).toBe(w.player.stats.shield);
    const events = steps(w, 0.2);
    expect(events).toContainEqual({ t: 'bossStart', boss: id });
    expect(w.phase).toBe('fight');
  });

  it('moves in smoothly, without a jump when the fight starts', () => {
    const w = emptyRun({ sector: SECTOR_OF[id] });
    startBoss(w, id);
    let jump = 0;
    let where = '';
    steps(w, BOSS_INTRO_TIME + 1.5, () => {
      const b = w.boss!;
      for (const p of b.parts) {
        const d = Math.hypot(p.x - p.px, p.y - p.py, p.z - p.pz);
        if (b.age > 0.05 && d > jump) {
          jump = d;
          where = `${p.key} at ${b.age.toFixed(2)} s`;
        }
      }
      return safe(w);
    });
    expect(jump, where).toBeLessThan(1.6);
  });

  it.each([1, 2, 3, 4, 5, 6])('stays in front of the player and never stops attacking (start %i)', (seed) => {
    const { w } = fight(id, { seed });
    let quiet = 0;
    let longest = 0;
    let most = 0;
    let beams = 0;
    let time = 0;
    let broken = 0;
    let furthest = 0;
    // The first minute without a scratch, then with enough damage to see every phase.
    const look = (): void => {
      const b = w.boss;
      if (!b || b.state !== 'fight') return;
      // The player moves, so that the attacks have somebody to aim at.
      time += 1 / 120;
      w.player.x = Math.sin(time * 0.7 + seed) * 15;
      if (!Number.isFinite(b.x + b.y + b.z + b.heading + b.bank + b.open + b.spin + b.rage)) broken++;
      // The Leviathan takes a wide turn when it dives below the fight.
      if (Math.abs(b.y) < 4) furthest = Math.max(furthest, Math.abs(b.x));
      quiet = w.hostile.count > 0 || w.beams.count > 0 || w.enemies.count > 0 ? 0 : quiet + 1 / 120;
      longest = Math.max(longest, quiet);
      most = Math.max(most, w.hostile.count);
      beams = Math.max(beams, w.beams.count);
    };
    steps(w, 60, () => {
      look();
      return safe(w);
    });
    beat(w, w.boss!.maxHp / 100, 200, look);
    expect(w.boss).toBeNull();
    expect(broken).toBe(0);
    expect(furthest).toBeLessThan(ARENA.halfW + 8);
    expect(longest).toBeLessThan(3.5);
    expect(most).toBeGreaterThan(20);
    expect(most).toBeLessThan(LIMITS.hostileShots * 0.8);
    expect(beams).toBeLessThan(LIMITS.beams);
  });

  it('can be beaten, goes through all of its phases and tells everybody', () => {
    const { w, b, events } = fight(id);
    const all = [...events, ...beat(w, b.maxHp / 100)];
    expect(w.boss).toBeNull();
    const phases = all.filter((e) => e.t === 'bossPhase').map((e) => e.phase);
    expect(phases).toEqual(Array.from({ length: BOSS_PHASES[id] - 1 }, (_, i) => i + 2));
    const order = all.filter((e) => e.t === 'bossStart' || e.t === 'bossDown' || e.t === 'bossGone').map((e) => e.t);
    expect(order).toEqual(['bossStart', 'bossDown', 'bossGone']);
    expect(all.filter((e) => e.t === 'bossBlast').length).toBeGreaterThan(8);
    expect(b.hp).toBe(0);
    expect(w.score.points).toBeGreaterThan(7000);
    expect(w.stats.bossTime).toBeGreaterThan(5);
  });

  it('loses something useful with every new phase', () => {
    const { w } = fight(id);
    w.player.x = w.player.px = ARENA.halfW;
    const kinds: string[] = [];
    let phase = 1;
    beat(w, 400, 200, () => {
      const b = w.boss;
      if (!b || b.phase === phase) return;
      phase = b.phase;
      const found: string[] = [];
      w.pickups.forEach((p) => {
        if (p.kind !== 'salvage' && p.age < 0.1) found.push(p.kind);
      });
      kinds.push(...found);
    });
    expect(kinds).toHaveLength(BOSS_PHASES[id] - 1);
  });

  it('leaves an empty stage: no shots, no beams, no helpers', () => {
    const { w } = fight(id);
    beat(w, 700);
    steps(w, 1, safe);
    expect(w.hostile.count + w.beams.count + w.enemies.count).toBe(0);
    expect(w.bossScript.idle).toBe(true);
  });

  it('health never goes up and the bar ends at zero', () => {
    const { w, b } = fight(id);
    let last = b.hp;
    expect(b.hp).toBeCloseTo(b.maxHp);
    let gained = 0;
    beat(w, 600, 200, () => {
      gained += Math.max(0, b.hp - last);
      last = b.hp;
    });
    // The surviving twin takes a breath and gets some health back. Nobody else does.
    if (id !== 'twins') expect(gained).toBe(0);
    expect(last).toBe(0);
  });

  it('is tougher on higher difficulties', () => {
    const hp = (['cadet', 'pilot', 'ace', 'eclipse'] as DifficultyId[]).map(
      (difficulty) => fight(id, { difficulty }).b.maxHp,
    );
    expect(hp).toEqual([...hp].sort((x, y) => x - y));
  });

  it('a stronger ship needs less time', () => {
    const time = (upgrades: RunOptions['upgrades'], level: number): number => {
      const w = emptyRun({ sector: SECTOR_OF[id], ...(upgrades ? { upgrades } : {}) });
      w.player.level = level;
      startBoss(w, id);
      const { maxHp } = w.boss!;
      const dps = [0, 95, 139, 209, 289, 401][level]! * w.player.stats.damage * w.player.stats.fireRate;
      return maxHp / dps;
    };
    expect(time({ damage: 5, rate: 5 }, 5)).toBeLessThan(time({}, 2) * 0.75);
  });

  it('works while Overdrive slows it down', () => {
    const { w } = fight(id);
    w.player.overdrive = 1;
    steps(w, 1 / 120, { ...idleInput(), overdrive: true });
    steps(w, 4, safe);
    expect(w.boss).not.toBeNull();
    beat(w, 700);
    expect(w.boss).toBeNull();
  });
});
