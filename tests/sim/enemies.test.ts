import { describe, expect, it } from 'vitest';
import { DIFFICULTY_ORDER, ENEMIES } from '@/content/enemies';
import { PATHS, type PathId } from '@/content/paths';
import { idleInput } from '@/sim/bot';
import { ARENA } from '@/sim/config';
import { damageEnemy } from '@/sim/damage';
import type { SimEvent } from '@/sim/events';
import type { DifficultyId, Enemy, EnemyId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps } from '../helpers';

const KINDS = Object.keys(ENEMIES) as EnemyId[];
/** These fly to a spot and fight from there. */
const STATIONED = ['dart', 'hornet', 'needle', 'bulwark', 'brood'] as const;

/** The player only watches and cannot be hurt. */
const watch = (w: World, seconds: number, each: (w: World) => void = () => {}): SimEvent[] =>
  steps(w, seconds, () => {
    w.player.invuln = 1;
    each(w);
    return idleInput();
  });

const arrive = (kind: EnemyId, o: Partial<Enemy> = {}, difficulty: DifficultyId = 'pilot'): { w: World; e: Enemy } => {
  const w = emptyRun({ difficulty });
  return { w, e: w.spawnEnemy(kind, 4, -78, { hx: 4, hz: -30, y: 12, ...o })! };
};

describe('every enemy', () => {
  it.each(KINDS)('%s can be destroyed and gives points', (kind) => {
    const w = emptyRun();
    const e = w.spawnEnemy(kind, 0, -20)!;
    // Twice: once for the shield, once for the hull.
    damageEnemy(w, e, 1e6, 'bolt', 0, -20);
    damageEnemy(w, e, 1e6, 'bolt', 0, -20);
    const kill = w.drainEvents().find((x) => x.t === 'kill');
    expect(kill).toMatchObject({ enemy: kind });
    expect(w.score.points).toBeGreaterThan(0);
    expect(w.stats.kills).toBe(kind === 'mine' ? 0 : 1);
    steps(w, 0.1);
    expect(w.enemies.find((x) => x.kind === kind && !x.dead)).toBeNull();
  });

  it.each(KINDS)('%s takes more hits on higher difficulties and as an elite', (kind) => {
    const hp = DIFFICULTY_ORDER.map((difficulty) => emptyRun({ difficulty }).spawnEnemy(kind, 0, -20)!.maxHp);
    expect(hp).toEqual([...hp].sort((a, b) => a - b));
    expect(new Set(hp).size).toBe(4);
    expect(emptyRun().spawnEnemy(kind, 0, -20, { elite: true })!.maxHp).toBeGreaterThan(hp[1]! * 2);
  });

  it.each(KINDS)('%s never produces broken numbers', (kind) => {
    const w = emptyRun();
    for (const elite of [false, true])
      w.spawnEnemy(kind, elite ? -6 : 6, -70, { hx: elite ? -6 : 6, hz: -28, y: 10, elite });
    watch(w, 25, () => {
      w.enemies.forEach((e) => {
        for (const v of [e.x, e.y, e.z, e.heading, e.bank, e.charge]) expect(Number.isFinite(v)).toBe(true);
        expect(e.charge).toBeGreaterThanOrEqual(0);
        expect(e.charge).toBeLessThanOrEqual(1);
      });
    });
  });

  it.each(KINDS)('%s does not stay forever', (kind) => {
    // Mines drift, everything else flies on its own.
    const { w } = arrive(kind, kind === 'mine' ? { vz: 3.4 } : {});
    // The Brood is the longest guest, and even that one leaves.
    watch(w, 75);
    expect(w.enemies.find((e) => e.kind === kind && e.age > 60)).toBeNull();
  });
});

describe('arrival', () => {
  it.each(STATIONED)('%s reaches its spot on the fight plane', (kind) => {
    const { w, e } = arrive(kind);
    watch(w, 3.05);
    expect(e.y).toBeCloseTo(0, 1);
    if (kind !== 'dart') expect(Math.hypot(e.x - 4, e.z + 30)).toBeLessThan(6);
  });

  it('nobody appears out of nowhere: they all start outside the view', () => {
    for (const id of Object.keys(PATHS) as PathId[]) {
      const [x, y, z] = PATHS[id].points;
      expect(Math.abs(x!) > 26 || Math.abs(y!) > 16 || z! < ARENA.spawnZ, id).toBe(true);
    }
  });
});

describe('what they do', () => {
  it('Mites keep the shape of their path and leave at its end', () => {
    const w = emptyRun();
    const e = w.spawnOnPath('mite', 'swoop', { speed: 23 })!;
    const mirror = w.spawnOnPath('mite', 'swoop', { speed: 23, mirror: true })!;
    watch(w, 2.5);
    expect(mirror.x).toBeCloseTo(-e.x);
    expect(mirror.z).toBeCloseTo(e.z);
    watch(w, PATHS.swoop.length / 23);
    expect(w.enemies.count).toBe(0);
  });

  it('only Mites marked as shooters fire', () => {
    const shots = (shooter: boolean): number => {
      const w = emptyRun();
      for (let i = 0; i < 4; i++) w.spawnOnPath('mite', 'serpent', { shooter, offX: i });
      return watch(w, 5).filter((e) => e.t === 'enemyFire').length;
    };
    expect(shots(false)).toBe(0);
    expect(shots(true)).toBeGreaterThan(2);
  });

  it('a Dart locks its course before it rushes, so stepping aside works', () => {
    const { w, e } = arrive('dart');
    let locked = 0;
    const events = watch(w, 2.6, () => {
      if (e.state === 1 && e.timer >= 0.56) locked ||= e.heading;
      // Moves away as soon as the course is fixed.
      if (locked) w.player.x = Math.min(ARENA.halfW, w.player.x + 0.2);
    });
    expect(events.some((x) => x.t === 'dartRush')).toBe(true);
    expect(e.heading).toBeCloseTo(locked, 5);
    expect(e.speed).toBeGreaterThan(40);
  });

  it.each([
    ['a Hornet fires bursts of three', false, 3, 1],
    ['an elite Hornet fires bursts of five pairs', true, 5, 2],
  ])('%s', (_name, elite, size, perShot) => {
    const { w } = arrive('hornet', { elite });
    const bursts: number[] = [];
    let shots = 0;
    let last = -9;
    watch(w, 7, () => {
      if (w.hostile.count > shots) {
        expect(w.hostile.count - shots).toBe(perShot);
        if (w.time - last > 0.5) bursts.push(0);
        bursts[bursts.length - 1]!++;
        last = w.time;
      }
      shots = w.hostile.count;
    });
    expect(bursts.length).toBeGreaterThanOrEqual(2);
    expect(bursts[0]).toBe(size);
  });

  it('a Weaver fires a fan with gaps a ship fits through', () => {
    const w = emptyRun();
    const e = w.spawnEnemy('weaver', 0, -30, { hx: 0, b: 1, fireT: 0.05 })!;
    watch(w, 0.2);
    expect(w.hostile.count).toBe(5);
    const headings = Array.from({ length: 5 }, (_, i) => w.hostile.items[i]!.heading).sort((a, b) => a - b);
    const distance = w.player.z - e.z;
    for (let i = 1; i < 5; i++) {
      const gap = (headings[i]! - headings[i - 1]!) * distance;
      expect(gap).toBeGreaterThan(2 * (w.player.stats.hitR + 0.4) * 1.5);
    }
  });

  it('a Sower crosses the screen and drops mines', () => {
    const w = emptyRun();
    w.spawnEnemy('sower', -29, -34, { hz: -34, mirror: 1, y: 7, fireT: 0.9 });
    let mines = 0;
    watch(w, 4, () => {
      let n = 0;
      w.enemies.forEach((e) => (n += Number(e.kind === 'mine')));
      mines = Math.max(mines, n);
    });
    expect(mines).toBeGreaterThanOrEqual(2);
    watch(w, 6);
    expect(w.enemies.find((e) => e.kind === 'sower')).toBeNull();
  });

  it('a mine goes off near the ship, but not right away', () => {
    const w = emptyRun();
    w.spawnEnemy('mine', 0, -2, { vz: 0 });
    watch(w, 0.9);
    expect(w.hostile.count).toBe(0);
    const events = watch(w, 0.8);
    expect(events.some((e) => e.t === 'mineBlast')).toBe(true);
    expect(w.enemies.count).toBe(0);
    expect(w.hostile.count).toBeGreaterThan(8);
  });

  it('a Needle shows a thin line first, then burns, and stops aiming in between', () => {
    const { w, e } = arrive('needle');
    const seen: string[] = [];
    let fired = 0;
    let aim = 0;
    watch(w, 6, () => {
      if (fired) return;
      const b = w.beams.count > 0 ? w.beams.items[0]! : null;
      if (!b) return;
      if (b.age < b.warm) {
        if (b.warm - b.age < 0.3) aim ||= e.heading;
        w.player.x = Math.sin(w.time) * 10;
        if (!seen.includes('warn')) seen.push('warn');
      } else {
        fired = w.time;
        seen.push('fire');
        expect(b.heading).toBeCloseTo(aim, 5);
      }
    });
    expect(seen).toEqual(['warn', 'fire']);
  });

  it('a beam disappears together with the Needle that made it', () => {
    const { w, e } = arrive('needle');
    watch(w, 2.4);
    expect(w.beams.count).toBe(1);
    damageEnemy(w, e, 1e6, 'bolt', e.x, e.z);
    watch(w, 0.05);
    expect(w.beams.count).toBe(0);
  });

  it('a Bulwark gets its shield back when it is left alone', () => {
    const { w, e } = arrive('bulwark');
    watch(w, 2.5);
    damageEnemy(w, e, e.shield + 1, 'bolt', e.x, e.z);
    expect(w.drainEvents().some((x) => x.t === 'shieldBreak')).toBe(true);
    expect(e.shield).toBe(0);
    watch(w, 5);
    expect(e.shield).toBe(0);
    watch(w, 1);
    expect(e.shield).toBe(e.shieldMax);
  });

  it('missiles are good against shields', () => {
    const { w, e } = arrive('bulwark');
    const before = e.shield;
    damageEnemy(w, e, 10, 'bolt', 0, 0);
    const byBolt = before - e.shield;
    damageEnemy(w, e, 10, 'missile', 0, 0);
    expect(before - byBolt - e.shield).toBeCloseTo(byBolt * 2.5);
  });

  it('a Brood launches Mites that hunt the player', () => {
    const { w } = arrive('brood');
    w.player.x = -12;
    let events: SimEvent[] = [];
    for (let i = 0; i < 60 && !events.some((e) => e.t === 'launch'); i++) events = watch(w, 0.1);
    const mites = w.enemies.items.slice(0, w.enemies.count).filter((e) => e.kind === 'mite');
    expect(mites).toHaveLength(4);
    const distance = (e: Enemy): number => Math.hypot(e.x - w.player.x, e.z - w.player.z);
    const before = mites.map(distance);
    // They fan out first, then turn and dive.
    watch(w, 2);
    mites.forEach((e, i) => expect(distance(e)).toBeLessThan(before[i]! - 8));
  });

  it('they hold their fire while the player has no ship', () => {
    const w = emptyRun();
    w.spawnEnemy('weaver', 0, -30, { hx: 0, b: 1, fireT: 0 });
    w.player.alive = false;
    w.player.respawnT = 99;
    steps(w, 2);
    expect(w.hostile.count).toBe(0);
  });

  it('shots are faster on higher difficulties', () => {
    const speed = DIFFICULTY_ORDER.map((difficulty) => {
      const s = emptyRun({ difficulty }).shootHostile('orb', 0, -20, Math.PI, 10)!;
      return Math.hypot(s.vx, s.vz);
    });
    expect(speed).toEqual([...speed].sort((a, b) => a - b));
  });
});
