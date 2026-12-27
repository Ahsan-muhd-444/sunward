import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import { rankRun, RANKS, type RankResult } from '@/game/rank';
import type { RunStats, SectorId } from '@/sim/types';
import { emptyRun } from '../helpers';

const HULL = 100;

/** Everything destroyed, a long chain and a good aim. Only the ship had a hard time: `ships` are full hulls. */
const flight = (sector: SectorId, deaths: number, ships: number): RankResult => {
  const stats: RunStats = {
    ...emptyRun().stats,
    spawned: 100,
    kills: 97,
    shots: 1000,
    hits: 430,
    bestMultiplier: 8,
    grazes: 30,
    deaths,
    hullDamage: ships * HULL,
  };
  return rankRun(stats, HULL, sector);
};

const worth = (r: RankResult): number => RANKS.indexOf(r.rank);

describe('the rank of a flight', () => {
  it.each(SECTOR_ORDER)('is an S for a clean flight through %s, and never with a lost ship', (sector) => {
    expect(flight(sector, 0, 0.05).rank).toBe('S');
    expect(flight(sector, 1, 0).rank).not.toBe('S');
  });

  it('forgives more, the harder the sector is', () => {
    for (let i = 1; i < SECTOR_ORDER.length; i++) {
      const [before, now] = [SECTOR_ORDER[i - 1]!, SECTOR_ORDER[i]!];
      // A lost ship, and a hull with holes in it
      expect(flight(now, 2, 9).points, now).toBeGreaterThanOrEqual(flight(before, 2, 9).points);
      expect(flight(now, 0, 1).points, now).toBeGreaterThanOrEqual(flight(before, 0, 1).points);
    }
    expect(flight('horizon', 0, 1).points).toBeGreaterThan(flight('rime', 0, 1).points + 10);
    expect(flight('horizon', 2, 2.5).points).toBeGreaterThan(flight('rime', 2, 2.5).points + 15);
  });

  it('is worth something for everybody who gets through the last sectors', () => {
    // An expert loses about two or three ships there, and that is a great flight.
    expect(worth(flight('horizon', 3, 3.6))).toBeGreaterThanOrEqual(RANKS.indexOf('C'));
    expect(worth(flight('nest', 2, 2.6))).toBeGreaterThanOrEqual(RANKS.indexOf('B'));
    expect(worth(flight('horizon', 0, 1))).toBeGreaterThanOrEqual(RANKS.indexOf('A'));
  });

  it('is still strict at the start', () => {
    expect(worth(flight('rime', 2, 2.4))).toBeLessThanOrEqual(RANKS.indexOf('C'));
    expect(flight('rime', 0, 1).rank).not.toBe('S');
  });
});
