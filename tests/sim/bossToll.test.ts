import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { startBoss } from '@/sim/boss';
import { emptyRun, PILOTS, playWithBot, usualPlane } from '../helpers';

/**
 * How many ships an average player loses against each boss, with the plane of that sector. The first number is the
 * least, the second one the most. Every boss costs more than the one before it, and none of them is a wall.
 */
const TOLL: readonly (readonly [least: number, most: number])[] = [
  [1.2, 3.6],
  [1.6, 4.4],
  [2, 5],
  [2.4, 6],
  [2.8, 7],
  [3.2, 7.6],
  [3.6, 8.4],
  [4.2, 9.4],
  [4.8, 10.5],
  [5.6, 13],
];
const FIGHTS = 8;

describe('what a boss costs an average player', () => {
  it('goes up from boss to boss', () => {
    expect(TOLL).toHaveLength(SECTOR_ORDER.length);
    for (let i = 1; i < TOLL.length; i++) {
      expect(TOLL[i]![0]).toBeGreaterThan(TOLL[i - 1]![0]);
      expect(TOLL[i]![1]).toBeGreaterThan(TOLL[i - 1]![1]);
    }
  });

  it.each(SECTOR_ORDER.map((id, i) => [SECTORS[id].boss, id, ...TOLL[i]!] as const))(
    '%s (%s) takes between %d and %d ships',
    (boss, sector, least, most) => {
      let lost = 0;
      let time = 0;
      for (let seed = 1; seed <= FIGHTS; seed++) {
        const w = emptyRun({ ...usualPlane(sector), seed, lives: 99 });
        w.player.level = 3;
        startBoss(w, boss);
        playWithBot(w, 300, PILOTS.average(), (x) => {
          if (!x.boss) x.setPhase('complete');
        });
        expect(w.boss, `fight ${seed} has no end`).toBeNull();
        lost += w.stats.deaths;
        time += w.stats.bossTime;
      }
      expect(lost / FIGHTS).toBeGreaterThanOrEqual(least);
      expect(lost / FIGHTS).toBeLessThanOrEqual(most);
      // Long enough to matter, short enough to try again.
      expect(time / FIGHTS).toBeGreaterThan(40);
      expect(time / FIGHTS).toBeLessThan(150);
    },
    60_000,
  );
});
