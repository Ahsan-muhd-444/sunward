import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import { SHIP_ORDER } from '@/content/ships';
import { ARENA, farSize } from '@/sim/config';
import { damagePlayer } from '@/sim/player';
import type { EnemyId, RockSize } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps, usualPlane, type RunOptions } from '../helpers';

/**
 * The first player flew into rocks on purpose to see how many hits a ship takes. It took fourteen small
 * rocks, and that was far too many. These tests repeat the experiment. Now it takes four.
 */
const hitsUntilLost = (hit: (w: World) => void, o: RunOptions = {}): number => {
  const w = emptyRun(o);
  // Without the Nova that would save it.
  w.player.nova = 0;
  let hits = 0;
  while (w.stats.deaths === 0 && hits < 40) {
    hit(w);
    hits++;
    // Longer than the moment in which the ship is safe, and shorter than the shield needs to recharge.
    steps(w, w.difficulty.mercy + 0.1);
  }
  return hits;
};

const intoRock =
  (size: RockSize) =>
  (w: World): void => {
    w.rocks.clear();
    w.spawnRock(size, w.player.x, w.player.z, 0, 0);
    steps(w, 0.02);
    // Its pieces would hit as well.
    w.rocks.clear();
  };

/** Damage of the first thing that an enemy fires. */
const fireOf = (kind: EnemyId): number => {
  const w = emptyRun();
  // Mites shoot while they fly along a path, all others from where they are.
  if (kind === 'mite') w.spawnOnPath(kind, 'swoop', { shooter: true });
  else w.spawnEnemy(kind, 0, kind === 'mine' ? -2 : -26, { fireT: 0.5 });
  for (let t = 0; t < 12; t += 0.05) {
    w.player.invuln = 1;
    steps(w, 0.05);
    if (w.hostile.count > 0) return w.hostile.items[0]!.dmg;
    if (w.beams.count > 0) return w.beams.items[0]!.dmg;
  }
  throw new Error(`${kind} never fired`);
};
const byShot =
  (kind: EnemyId) =>
  (w: World): void =>
    void damagePlayer(w, fireOf(kind), 0, 1);

describe('a new Kestrel on Medium is lost after', () => {
  it.each([
    [4, 'small', 0],
    [3, 'medium', 1],
    [2, 'large', 2],
    [2, 'very large', 3],
  ] as const)('%i hits by %s rocks', (hits, _, size) => {
    expect(hitsUntilLost(intoRock(size))).toBe(hits);
  });

  it.each([
    [5, 'weaver'],
    [5, 'mine'],
    [4, 'mite'],
    [4, 'hornet'],
    [3, 'bulwark'],
    [2, 'needle'],
  ] as const)('%i shots of a %s', (hits, kind) => {
    expect(hitsUntilLost(byShot(kind))).toBe(hits);
  });
});

describe('the difficulty decides how much a ship forgives', () => {
  it('and no step from Easy to Hard forgives more than the one before', () => {
    const until = (hurt: (w: World) => void): number[] =>
      (['easy', 'medium', 'hard'] as const).map((difficulty) => hitsUntilLost(hurt, { difficulty }));
    expect(until(byShot('weaver'))).toEqual([7, 5, 4]);
    expect(until(intoRock(0))).toEqual([6, 4, 4]);
  });

  it('a later sector forgives no more than the first one, even with every upgrade on board', () => {
    const hits = SECTOR_ORDER.map((sector) => hitsUntilLost(byShot('mite'), usualPlane(sector)));
    for (const [i, n] of hits.entries()) {
      expect(n, SECTOR_ORDER[i]).toBeLessThanOrEqual(6);
      expect(n, SECTOR_ORDER[i]).toBeGreaterThanOrEqual(3);
    }
    expect(hits.at(-1)).toBeLessThanOrEqual(hits[0]!);
  });

  it('nothing takes a full ship with a single hit', () => {
    for (const ship of SHIP_ORDER)
      expect(hitsUntilLost(intoRock(3), { ship, difficulty: 'hard' }), ship).toBeGreaterThan(1);
  });

  it('full armour makes a ship last much longer', () => {
    const bare = hitsUntilLost(intoRock(1));
    const armoured = hitsUntilLost(intoRock(1), { upgrades: { hull: 5, shield: 5 } });
    expect(armoured).toBeGreaterThanOrEqual(bare + 2);
  });
});

describe('the shield', () => {
  it.each(SHIP_ORDER)('of a %s needs a real break to recharge', (ship) => {
    const w = emptyRun({ ship });
    const { shield } = w.player.stats;
    damagePlayer(w, shield * 0.9, 0, 1);
    steps(w, 4);
    expect(w.player.shield).toBeLessThan(shield * 0.2);
    steps(w, 9);
    expect(w.player.shield).toBe(shield);
  });
});

describe('far away things are drawn a little larger', () => {
  it('up to a fifth, and never close to the ship', () => {
    expect(farSize(-60)).toBeCloseTo(1.2);
    expect(farSize(-36)).toBeCloseTo(1.2);
    for (let z = ARENA.minZ + 14; z <= ARENA.maxZ; z++) expect(farSize(z)).toBe(1);
  });

  /** Lets one shot fly past at a distance that only the larger size covers. */
  const graze = (put: (w: World, z: number) => { r: number }, z: number): boolean => {
    const w = emptyRun();
    const { r } = put(w, z);
    const before = w.stats.hits;
    const x = (r + 0.2) * 1.08;
    Object.assign(w.friendly.spawn()!, {
      kind: 'bolt',
      x,
      px: x,
      z: z + 6,
      pz: z + 6,
      vx: 0,
      vz: -60,
      r: 0.2,
      life: 1,
      aimed: true,
    });
    steps(w, 0.25);
    return w.stats.hits > before;
  };

  it.each([
    ['a ship', (w: World, z: number) => w.spawnEnemy('brood', 0, z, { hz: z })!],
    ['a rock', (w: World, z: number) => w.spawnRock(3, 0, z, 0, 0)!],
  ] as const)('%s can be hit where one sees it', (_, put) => {
    expect(graze(put, -36)).toBe(true);
    expect(graze(put, -8)).toBe(false);
  });
});
