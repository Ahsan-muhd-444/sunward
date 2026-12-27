import { describe, expect, it } from 'vitest';
import { ENDLESS_BOSS_EVERY } from '@/content/sectors';
import { Rng } from '@/core/rng';
import { Bot, idleInput } from '@/sim/bot';
import { STEP } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { DifficultyId, PlayerInput, SectorId } from '@/sim/types';
import type { World } from '@/sim/world';
import { makeRun, playWithBot, steps } from '../helpers';
import { problem } from './checks';

/** One number for everything that can be seen. */
const fingerprint = (w: World): string => {
  let sum = w.score.points + w.player.x * 7.13 + w.player.z * 3.77 + w.player.hull;
  for (const pool of [w.friendly, w.hostile, w.enemies, w.rocks, w.pickups]) {
    sum = sum * 1.0001 + pool.count;
    for (let i = 0; i < pool.count; i++) sum += pool.items[i]!.x * (i + 1.37) + pool.items[i]!.z;
  }
  return sum.toPrecision(15);
};

describe('the same flight again', () => {
  const fly = (seed: number): string[] => {
    const w = makeRun({ seed, sector: 'tempest', lives: 20 });
    const bot = new Bot(1);
    const prints: string[] = [];
    for (let i = 0; i < 80 / STEP; i++) {
      w.step(bot.think(w));
      if (i % 600 === 0) prints.push(fingerprint(w));
    }
    return prints;
  };

  it('is identical down to the last digit with the same seed', () => {
    expect(fly(5)).toEqual(fly(5));
  });

  it('is different with another seed', () => {
    expect(fly(5)).not.toEqual(fly(6));
  });
});

describe('a lost flight', () => {
  it('ends after the last ship, once, and then nothing moves any more', () => {
    const w = makeRun({ difficulty: 'eclipse', lives: 1, sector: 'corona' });
    const events: SimEvent[] = [];
    for (let t = 0; t < 240 && !w.finished; t += 1) events.push(...steps(w, 1, idleInput()));
    expect(w.phase).toBe('over');
    expect(events.filter((e) => e.t === 'gameOver')).toHaveLength(1);
    expect(events.filter((e) => e.t === 'sectorClear')).toHaveLength(0);
    const before = fingerprint(w);
    expect(steps(w, 2)).toEqual([]);
    expect(fingerprint(w)).toBe(before);
  });
});

describe('endless', () => {
  let n = 0;
  let found: string | null = null;
  const r = playWithBot(
    makeRun({
      mode: 'endless',
      seed: 3,
      lives: 400,
      upgrades: { hull: 5, shield: 5, regen: 5, damage: 5, rate: 5, missiles: 5, nova: 5 },
    }),
    900,
    1,
    (w) => {
      if (n++ % 24 === 0) found ??= problem(w);
    },
  );
  const waves = r.events.flatMap((e) => (e.t === 'wave' ? [e.index] : []));

  it('goes on wave after wave', () => {
    expect(r.world.finished).toBe(false);
    expect(waves.length).toBeGreaterThan(ENDLESS_BOSS_EVERY * 2);
    expect(waves).toEqual(waves.map((_, i) => i + 1));
  });

  it('brings a boss every fifth wave, a different one each time', () => {
    const bosses = r.events.flatMap((e) => (e.t === 'bossStart' ? [e.boss] : []));
    expect(bosses.length).toBeGreaterThanOrEqual(2);
    expect(bosses.slice(0, 5)).toEqual(
      ['harrow', 'leviathan', 'anvil', 'twins', 'eclipse'].slice(0, Math.min(5, bosses.length)),
    );
  });

  it('has no broken numbers after a quarter of an hour', () => {
    expect(found).toBeNull();
    expect(r.world.pressure).toBeGreaterThan(5);
  });
});

describe('the flight behind the title', () => {
  it('goes on forever without a boss, a crash or an end', () => {
    const w = makeRun({ mode: 'demo', seed: 21 });
    const r = playWithBot(w, 420, 1);
    expect(r.seconds).toBeCloseTo(420, 0);
    expect(w.finished).toBe(false);
    for (const t of ['bossWarning', 'bossStart', 'playerDeath', 'gameOver', 'sectorClear', 'radio'])
      expect(
        r.events.some((e) => e.t === t),
        t,
      ).toBe(false);
    // There is something to look at all the time.
    expect(r.events.filter((e) => e.t === 'kill').length).toBeGreaterThan(60);
  });
});

describe('a cat on the keyboard', () => {
  it.each([
    ['rime', 'cadet', 1],
    ['tempest', 'pilot', 2],
    ['foundry', 'ace', 3],
    ['cinder', 'eclipse', 4],
    ['corona', 'pilot', 5],
  ] as [SectorId, DifficultyId, number][])('cannot break %s on %s', (sector, difficulty, seed) => {
    const rng = new Rng(seed * 991);
    const w = makeRun({ sector, difficulty, seed, lives: 200 });
    let input: PlayerInput = idleInput();
    let bad: string | null = null;
    for (let i = 0; i < 150 / STEP && !w.finished; i++) {
      if (rng.chance(0.06)) {
        input = {
          moveX: rng.range(-1, 1),
          moveZ: rng.range(-1, 1),
          target: rng.chance(0.3) ? { x: rng.range(-90, 90), z: rng.range(-90, 90) } : null,
          fire: rng.chance(0.8),
          dash: rng.chance(0.4),
          nova: rng.chance(0.2),
          overdrive: rng.chance(0.4),
        };
      }
      w.step(input);
      w.drainEvents();
      if (i % 12 === 0) bad ??= problem(w);
    }
    expect(bad).toBeNull();
  });
});
