import { describe, expect, it } from 'vitest';
import { SECTORS } from '@/content/sectors';
import { BOSS_PHASES } from '@/game/hud';
import { Bot, idleInput } from '@/sim/bot';
import { startBoss } from '@/sim/boss';
import { damagePart } from '@/sim/bossKit';
import { BOSS_INTRO_TIME } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { BossId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, playWithBot, steps, usualPlane, type RunOptions } from '../helpers';

const LIST = Object.values(SECTORS).map((s) => [s.boss, s] as const);

const safe = (w: World): ReturnType<typeof idleInput> => {
  w.player.invuln = 1;
  return idleInput();
};

/** The boss in its own sector, right after the entrance and in the wanted phase. */
const fight = (id: BossId, phase = 1, o: RunOptions = {}): World => {
  const sector = Object.values(SECTORS).find((s) => s.boss === id)!.id;
  const w = emptyRun({ sector, ...o });
  startBoss(w, id);
  steps(w, BOSS_INTRO_TIME + 0.05, safe);
  // Every phase before it lasts a moment as well.
  for (let now = 1; now < phase; now++) {
    steps(w, 3, safe);
    for (let i = 0; i < 4000 && w.boss!.phase <= now; i++) {
      const b = w.boss!;
      // Without its head the Leviathan is gone at once, so the body goes first.
      for (const p of b.parts)
        if (p.state === 'open' && p.key !== 'head' && b.phase <= now) damagePart(w, b, p, p.maxHp * 0.01);
      steps(w, 1 / 120, safe);
    }
  }
  expect(w.boss!.phase).toBe(phase);
  return w;
};

const ATTACKS = new Set<SimEvent['t']>(['enemyFire', 'beamWarn', 'dartRush', 'launch']);

/** The longest time in which the boss started nothing at all. */
const longestBreak = (w: World, seconds: number): number => {
  let since = 0;
  let longest = 0;
  let time = 0;
  for (let i = 0; i < seconds * 120; i++) {
    time += 1 / 120;
    // The pilot moves, so that there is somebody to aim at.
    w.player.x = Math.sin(time * 0.7) * 14;
    const events = steps(w, 1 / 120, safe);
    since = events.some((e) => ATTACKS.has(e.t)) ? 0 : since + 1 / 120;
    longest = Math.max(longest, since);
  }
  return longest;
};

/** How far from the middle of the ship something may pass and still count as aimed. */
const CLOSE = 1.6;

/**
 * Attacks per second that go to the place where the ship is at that moment. Everything else is only decoration for
 * somebody who has found a quiet corner.
 */
const aimedPerSecond = (w: World, seconds: number): number => {
  const known = new Set<number>();
  const p = w.player;
  let count = 0;
  for (let i = 0; i < seconds * 120; i++) {
    p.x = Math.sin((i / 120) * 0.7) * 14;
    steps(w, 1 / 120, safe);
    for (let k = 0; k < w.hostile.count; k++) {
      const s = w.hostile.items[k]!;
      if (known.has(s.id)) continue;
      known.add(s.id);
      const v = Math.hypot(s.vx, s.vz) || 1;
      const along = ((p.x - s.x) * s.vx + (p.z - s.z) * s.vz) / v;
      const off = Math.abs((p.x - s.x) * s.vz - (p.z - s.z) * s.vx) / v;
      if (along > 4 && off < CLOSE) count++;
    }
    for (let k = 0; k < w.beams.count; k++) {
      const b = w.beams.items[k]!;
      if (known.has(-b.id - 1)) continue;
      known.add(-b.id - 1);
      const off = Math.abs((p.z - b.z) * Math.sin(b.heading) - (p.x - b.x) * Math.cos(b.heading));
      if (off < b.width / 2 + CLOSE) count++;
    }
  }
  return count / seconds;
};

/** Seconds until a pilot who does nothing has lost the first ship. */
const survives = (w: World, x: number): number => {
  w.player.x = w.player.px = x;
  w.player.invuln = 0;
  for (let t = 0; t < 60; t += 0.1) {
    steps(w, 0.1);
    if (!w.player.alive) return t;
  }
  return 60;
};

describe.each(LIST)('%s', (id, sector) => {
  const phases = Array.from({ length: BOSS_PHASES[id] }, (_, i) => i + 1);

  it.each(phases)('gives nobody a rest in phase %i', (phase) => {
    for (const seed of [1, 2]) {
      expect(longestBreak(fight(id, phase, { seed }), 40), `seed ${seed}`).toBeLessThan(1.9);
    }
  });

  it.each(phases)('really means the ship in phase %i', (phase) => {
    const mean = [1, 2, 3].reduce((sum, seed) => sum + aimedPerSecond(fight(id, phase, { seed }), 30) / 3, 0);
    expect(mean).toBeGreaterThan(sector.index <= 5 ? 1.1 : 1.8);
  });

  it.each(phases)('whoever sits still in phase %i loses the ship within seconds', (phase) => {
    // On Hard, where no Nova saves a ship that does nothing.
    const times = [-12, 0, 12].flatMap((x) =>
      [1, 2].map((seed) => survives(fight(id, phase, { seed, difficulty: 'hard' }), x)),
    );
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    expect(mean, times.map((t) => t.toFixed(1)).join(' ')).toBeLessThan(11 - sector.index * 0.5);
  });

  it.each(phases.slice(1))('phase %i starts with an empty screen', (phase) => {
    const w = fight(id, phase - 1);
    steps(w, 6, safe);
    const b = w.boss!;
    let shots = -1;
    for (let i = 0; i < 4000 && b.phase < phase; i++) {
      for (const p of b.parts) {
        if (p.state !== 'open' || p.key === 'head' || b.phase >= phase) continue;
        damagePart(w, b, p, p.maxHp * 0.01);
        if (b.phase === phase) shots = w.hostile.count + w.beams.count;
      }
      steps(w, 1 / 120, safe);
    }
    // Some phases start in the middle of a step, then the first shots of the new one may be there already.
    expect(b.phase).toBe(phase);
    expect(shots).toBeLessThanOrEqual(0);
  });

  it('can be beaten by a perfect pilot with the plane of that sector', () => {
    let lost = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const w = emptyRun({ ...usualPlane(sector.id), seed, lives: 30 });
      w.player.level = 3;
      startBoss(w, id);
      playWithBot(w, 200, new Bot(1), (x) => {
        if (!x.boss) x.setPhase('complete');
      });
      expect(w.boss, `seed ${seed}`).toBeNull();
      lost += w.stats.deaths;
    }
    expect(lost / 4).toBeLessThanOrEqual(1.5);
  });
});
