import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, DIFFICULTY_ORDER } from '@/content/enemies';
import { ENDLESS_BOSS_EVERY, endlessSector } from '@/content/sectors';
import type { Script } from '@/core/script';
import { idleInput } from '@/sim/bot';
import { Director } from '@/sim/director';
import type { SimEvent } from '@/sim/events';
import type { DifficultyId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, makeRun, steps } from '../helpers';

const safe = (w: World): ReturnType<typeof idleInput> => {
  w.player.invuln = 1;
  return idleInput();
};

const direct = (
  script: (d: Director) => Script,
  seconds: number,
  o = {},
): { w: World; events: SimEvent[]; done: boolean } => {
  const w = emptyRun(o);
  let done = false;
  w.script.start(
    (function* (): Script {
      yield* script(new Director(w));
      done = true;
    })(),
    'main',
  );
  const events = steps(w, seconds, () => safe(w));
  return { w, events, done };
};

describe('groups', () => {
  it('a squad comes one ship after the other', () => {
    const { w, done } = direct((d) => d.squad('mite', 'swoop', 6, { gap: 0.2, shooters: 3 }), 1.3);
    expect(done).toBe(true);
    expect(w.stats.spawned).toBe(6);
    const list = w.enemies.items.slice(0, w.enemies.count);
    expect(list.filter((e) => e.a > 0)).toHaveLength(2);
    const distances = list.map((e) => e.dist).sort((a, b) => a - b);
    for (let i = 1; i < distances.length; i++) expect(distances[i]! - distances[i - 1]!).toBeCloseTo(0.2 * 23, 0);
  });

  it('a pincer comes from both sides at once', () => {
    const { w } = direct((d) => d.pincer('mite', 'swoop', 5), 1.5);
    expect(w.stats.spawned).toBe(10);
    let sum = 0;
    w.enemies.forEach((e) => (sum += e.x));
    expect(sum).toBeCloseTo(0, 3);
  });

  it('stations are taken by one ship each', () => {
    const spots = [
      [-9, -30],
      [0, -34],
      [9, -30],
    ] as const;
    const { w } = direct((d) => d.station('hornet', spots), 3);
    expect(w.enemies.count).toBe(3);
    const homes = w.enemies.items.slice(0, 3).map((e) => [e.hx, e.hz]);
    expect(homes.sort()).toEqual(spots.map((s) => [...s]).sort());
  });

  it('rocks arrive in the promised number, more of them on higher difficulties', () => {
    const count = (difficulty: DifficultyId): number => {
      let n = 0;
      const { w } = direct((d) => d.rocks(8, 2), 0, { difficulty });
      const { spawnRock } = w;
      w.spawnRock = (...a) => {
        n++;
        return spawnRock.apply(w, a);
      };
      steps(w, 14, () => safe(w));
      return n;
    };
    for (const id of DIFFICULTY_ORDER) expect(count(id)).toBe(Math.round(16 * DIFFICULTIES[id].rocks));
  });
});

describe('waiting for an empty screen', () => {
  it('goes on as soon as everything is gone', () => {
    const w = emptyRun();
    const e = w.spawnEnemy('hornet', 0, -30, { state: 1 })!;
    const d = new Director(w);
    let done = false;
    w.script.start(
      (function* (): Script {
        yield d.cleared(20);
        done = true;
      })(),
    );
    steps(w, 2, () => safe(w));
    expect(done).toBe(false);
    e.dead = true;
    steps(w, 0.1, () => safe(w));
    expect(done).toBe(true);
  });

  it('does not wait for mines', () => {
    const w = emptyRun();
    w.spawnEnemy('mine', 10, -30, { vz: 0 });
    expect(new Director(w).cleared(20)()).toBe(true);
  });

  it('has a time limit, so a hidden ship can never stop the sector', () => {
    const w = emptyRun();
    w.spawnEnemy('brood', 0, -30);
    const wait = new Director(w).cleared(5);
    steps(w, 4.9, () => safe(w));
    expect(wait()).toBe(false);
    steps(w, 0.2, () => safe(w));
    expect(wait()).toBe(true);
  });
});

describe('a boss in a sector', () => {
  it('is announced, stops the rocks and ends the script when it is gone', () => {
    const w = emptyRun();
    const d = new Director(w);
    const log: string[] = [];
    w.script.start(
      (function* (): Script {
        d.also(d.rocks(100, 2));
        yield 1;
        yield* d.boss('harrow');
        log.push('after');
      })(),
      'main',
    );
    const events = steps(w, 4.5, () => safe(w));
    expect(events.map((e) => e.t)).toContain('bossWarning');
    expect(w.script.running('side')).toBe(false);
    expect(w.boss?.kind).toBe('harrow');
    expect(log).toEqual([]);
    w.boss = null;
    w.setPhase('fight');
    steps(w, 1.5, () => safe(w));
    expect(log).toEqual(['after']);
  });
});

describe('endless mode', () => {
  it('gets harder, sends a boss every few waves and travels on after each of them', () => {
    const w = makeRun({ mode: 'endless', sector: 'rime' });
    const waves: { index: number; heat: number }[] = [];
    const bosses: string[] = [];
    // Everything that shows up is removed after a moment, so that many waves fit into a short test.
    for (let t = 0; t < 420 && waves.length < 22; t += 0.25) {
      for (const e of steps(w, 0.25, () => ({ ...safe(w), pick: 1 }))) {
        if (e.t === 'wave') waves.push({ index: e.index, heat: w.heat.level });
        if (e.t === 'bossWarning') bosses.push(e.boss);
      }
      w.enemies.forEach((e) => {
        if (e.age > 0.8) e.dead = true;
      });
      if (w.boss?.state === 'fight') w.boss = null;
    }
    expect(waves.map((x) => x.index)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
    for (let i = 1; i < waves.length; i++) expect(waves[i]!.heat).toBeGreaterThan(waves[i - 1]!.heat);
    expect(bosses).toEqual(['harrow', 'leviathan', 'anvil', 'twins']);
    expect(endlessSector(1)).toBe('rime');
    const places = new Set(Array.from({ length: 5 }, (_, i) => endlessSector(i * ENDLESS_BOSS_EVERY + 1)));
    expect(places.size).toBe(5);
  });
});
