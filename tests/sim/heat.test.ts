import { describe, expect, it } from 'vitest';
import { DIFFICULTY_ORDER } from '@/content/enemies';
import { SECTOR_ORDER } from '@/content/sectors';
import { estimateDps } from '@/content/weapons';
import { idleInput } from '@/sim/bot';
import { startBoss } from '@/sim/boss';
import { warning } from '@/sim/heat';
import { damagePlayer } from '@/sim/player';
import type { SectorId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps, usualPlane } from '../helpers';

const watch = (w: World, seconds: number): number =>
  steps(w, seconds, () => {
    w.player.invuln = 1;
    return idleInput();
  }).filter((e) => e.t === 'enemyFire').length;

/** One value for every sector, in the order of the campaign. */
const climb = (value: (w: World) => number): number[] =>
  SECTOR_ORDER.map((sector: SectorId) => value(emptyRun({ sector })));

const rises = (list: number[], step: number): void => {
  for (let i = 1; i < list.length; i++) expect(list[i]! / list[i - 1]!, `step ${i}`).toBeGreaterThan(step);
};

describe('every sector is hotter than the one before', () => {
  it('the same enemy takes more hits', () => {
    rises(
      climb((w) => w.spawnEnemy('hornet', 0, -30)!.maxHp),
      1.05,
    );
  });

  it('the same rock takes more hits', () => {
    rises(
      climb((w) => w.spawnRock(2, 0, -30, 0, 9)!.maxHp),
      1.05,
    );
  });

  it('the same hit hurts more', () => {
    rises(
      climb((w) => {
        damagePlayer(w, 10, 0, 1);
        return w.player.stats.shield - w.player.shield;
      }),
      1.03,
    );
  });

  it('the same shot is faster', () => {
    rises(
      climb((w) => w.shootHostile('orb', 0, -30, Math.PI, 10)!.vz),
      1.02,
    );
  });

  it('the same enemy fires more often', () => {
    const shots = climb((w) => {
      for (let i = 0; i < 4; i++) w.spawnEnemy('weaver', -12 + i * 8, -30, { hx: -12 + i * 8, b: 1 });
      return watch(w, 9);
    });
    expect(shots.at(-1)).toBeGreaterThan(shots[0]! * 1.2);
  });

  it('the same boss is tougher when it comes back later in endless mode', () => {
    const hp = [1, 5, 12].map((level) => {
      const w = emptyRun();
      w.heatUp(level);
      startBoss(w, 'harrow');
      return w.boss!.maxHp;
    });
    rises(hp, 1.3);
  });
});

describe('the harder mode is harder, in every single level', () => {
  it.each(SECTOR_ORDER)('%s', (sector) => {
    const [easy, medium, hard] = DIFFICULTY_ORDER.map((difficulty) => {
      const w = emptyRun({ sector, difficulty });
      return [w.difficulty.damage * w.heat.damage, w.tempo, w.pace(10), w.attackers];
    });
    for (let i = 0; i < 4; i++) {
      expect(medium![i]).toBeGreaterThan(easy![i]!);
      expect(hard![i]).toBeGreaterThan(medium![i]!);
    }
  });

  it('and the last levels climb faster than the ones before', () => {
    const felt = SECTOR_ORDER.map((sector) => emptyRun({ sector }).heat.felt);
    expect(felt[9]! - felt[8]!).toBeGreaterThan((felt[4]! - felt[3]!) * 1.2);
  });
});

describe('the enemy keeps up with the plane', () => {
  it('nothing is gone before it can do anything, however many powers one brings along', () => {
    const seconds = SECTOR_ORDER.map((sector) => {
      const w = emptyRun(usualPlane(sector));
      return w.spawnEnemy('hornet', 0, -30)!.maxHp / estimateDps(w.player);
    });
    for (const [i, s] of seconds.entries()) {
      expect(s, SECTOR_ORDER[i]).toBeGreaterThan(seconds[0]! * 0.45);
      // And still, every power has to be felt.
      if (i > 0) expect(s, SECTOR_ORDER[i]).toBeLessThan(seconds[0]! * 0.9);
    }
  });
});

describe('heat has limits', () => {
  it('shots never get so fast that nobody can see them coming', () => {
    const w = emptyRun({ difficulty: 'hard' });
    w.heatUp(500);
    // The fastest normal shot needs at least three quarters of a second from its ship to the player.
    const { vz } = w.shootHostile('orb', 0, -30, Math.PI, 18.5)!;
    expect(32 / vz).toBeGreaterThan(0.75);
  });

  it('nobody turns into a wall of fire', () => {
    const count = (level: number): number => {
      const w = emptyRun();
      w.heatUp(level);
      w.spawnEnemy('weaver', 0, -30, { hx: 0, b: 1 });
      return watch(w, 9);
    };
    expect(count(500)).toBeLessThan(count(1) * 2.6);
  });
});

describe('warnings', () => {
  it('get shorter in a hotter place, but there is always time to see them', () => {
    const line = [0.7, 1, 1.4, 1.9, 2.6, 5].map((tempo) => warning(1, tempo));
    for (let i = 1; i < line.length; i++) expect(line[i]!).toBeLessThanOrEqual(line[i - 1]!);
    expect(line[0]).toBeGreaterThan(1.1);
    expect(line[2]).toBeLessThan(0.9);
    expect(line.at(-1)).toBeGreaterThanOrEqual(0.75);
  });
});
