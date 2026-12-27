import { describe, expect, it } from 'vitest';
import { SHIP_ORDER } from '@/content/ships';
import type { Script } from '@/core/script';
import { idleInput } from '@/sim/bot';
import { STEP } from '@/sim/config';
import { damageEnemy } from '@/sim/damage';
import { Director } from '@/sim/director';
import type { SimEvent } from '@/sim/events';
import type { DifficultyId, ShipId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps, type RunOptions } from '../helpers';

const play = (script: (d: Director) => Script, o: RunOptions = {}): World => {
  const w = emptyRun({ lives: 50, ...o });
  w.script.start(script(new Director(w)), 'main');
  return w;
};
const hurt = (events: readonly SimEvent[]): boolean =>
  events.some((e) => e.t === 'shieldHit' || e.t === 'hullHit' || e.t === 'playerDeath');
const DIFFICULTIES: DifficultyId[] = ['cadet', 'pilot', 'ace', 'eclipse'];

describe('walls of rock', () => {
  it.each(
    SHIP_ORDER.flatMap((ship) =>
      [
        [-7, 11, 0],
        [8, 10, 0],
        [10, 9, 0.35],
        [-11, 9, -0.4],
        [12, 9, 0.45],
        [0, 9, 0],
      ].map(([gap, width, slant]) => [ship, gap, width, slant] as [ShipId, number, number, number]),
    ),
  )('%s fits through a gap at %d that is %d wide with slant %d, without a shot', (ship, gap, width, slant) => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = play((d) => d.wall(gap, { width, slant }), { ship, seed });
      w.player.x = w.player.px = gap;
      expect(hurt(steps(w, 11)), `seed ${seed}`).toBe(false);
      expect(w.rocks.count).toBe(0);
    }
  });

  it('there is no other way through', () => {
    for (const x of [-18, -12, 6, 12, 18]) {
      const w = play((d) => d.wall(-3));
      w.player.x = w.player.px = x;
      expect(hurt(steps(w, 9)), `at ${x}`).toBe(true);
    }
  });

  it('it can be shot to pieces, and the rock in the gap carries something', () => {
    const w = play((d) => d.wall(0, { rich: true }));
    steps(w, STEP);
    const rich = w.rocks.items.slice(0, w.rocks.count).filter((r) => r.rich);
    expect(rich).toHaveLength(1);
    const events = steps(w, 7, { ...idleInput(), fire: true });
    expect(events.some((e) => e.t === 'rockBreak' && e.rich)).toBe(true);
  });
});

describe('mines on a string', () => {
  const still = (w: World): World => {
    w.player.invuln = 1;
    return w;
  };
  const rise = (script: (d: Director) => Script, difficulty: DifficultyId = 'pilot'): World => {
    const w = play(script, { difficulty });
    w.player.z = w.player.pz = 6;
    steps(w, 3, () => (still(w), idleInput()));
    return w;
  };
  const burn = (w: World): { blasts: number; most: number; seconds: number } => {
    let blasts = 0;
    let most = 0;
    let seconds = 0;
    while (w.enemies.count > 0 && seconds < 8) {
      const n = steps(w, STEP, () => (still(w), idleInput())).filter((e) => e.t === 'kill').length;
      blasts += n;
      most = Math.max(most, n);
      seconds += STEP;
    }
    return { blasts, most, seconds };
  };
  const front = (w: World) => w.enemies.items.slice(0, w.enemies.count).reduce((a, b) => (a.z > b.z ? a : b));

  it('rise out of the deep where everybody can see them, all equally far apart', () => {
    const w = play((d) => d.fuse());
    const first = steps(w, 0.3).concat(steps(w, 0.1));
    expect(hurt(first)).toBe(false);
    expect(w.enemies.count).toBeGreaterThan(8);
    for (let i = 0; i < w.enemies.count; i++) expect(w.enemies.items[i]!.y).toBeLessThan(-2);
    steps(w, 2.6);
    const line = w.enemies.items.slice(0, w.enemies.count).sort((a, b) => b.z - a.z);
    expect(line.length).toBeGreaterThan(25);
    for (const e of line) {
      expect(e.y).toBeGreaterThan(-0.5);
      expect(Math.abs(e.x)).toBeLessThan(17);
    }
    for (let i = 1; i < line.length; i++) {
      const gap = Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.z - line[i - 1]!.z);
      expect(gap).toBeGreaterThan(2.4);
      expect(gap).toBeLessThan(3.6);
    }
  });

  it.each(DIFFICULTIES)('burn from one end to the other on %s, one after the other', (difficulty) => {
    const w = rise((d) => d.fuse(), difficulty);
    const count = w.enemies.count;
    const end = front(w);
    damageEnemy(w, end, 999, 'bolt', end.x, end.z);
    const r = burn(w);
    expect(w.enemies.count).toBe(0);
    // The first one was hit before the counting started.
    expect(r.blasts).toBeGreaterThanOrEqual(count - 1);
    expect(r.most).toBeLessThanOrEqual(3);
    expect(r.seconds).toBeGreaterThan(0.8);
    expect(r.seconds).toBeLessThan(4);
  });

  it('two crossed strings burn together', () => {
    const w = rise((d) => d.fuse({ double: true, turns: 1.5 }));
    const count = w.enemies.count;
    expect(count).toBeGreaterThan(48);
    const end = front(w);
    damageEnemy(w, end, 999, 'bolt', end.x, end.z);
    const r = burn(w);
    expect(w.enemies.count).toBe(0);
    expect(r.blasts).toBeGreaterThanOrEqual(count - 1);
    expect(r.most).toBeLessThanOrEqual(8);
  });

  it('coming too close sets the string on fire as well', () => {
    const w = rise((d) => d.fuse({ swing: 0, length: 30 }));
    w.player.z = w.player.pz = front(w).z + 4;
    const events = steps(w, 3, () => (still(w), idleInput()));
    expect(events.some((e) => e.t === 'mineBlast')).toBe(true);
    expect(events.filter((e) => e.t === 'kill').length).toBeGreaterThan(6);
    expect(w.enemies.count).toBe(0);
  });

  it('whoever keeps away only sees them pass by', () => {
    const w = play((d) => d.fuse({ swing: 0, length: 20 }));
    w.player.x = w.player.px = 15;
    const events = steps(w, 12);
    expect(hurt(events)).toBe(false);
    expect(events.some((e) => e.t === 'mineBlast' || e.t === 'kill')).toBe(false);
    expect(w.enemies.count).toBe(0);
  });
});

describe('barrages', () => {
  const COLUMNS = [-18, -10, -2, 6, 14];
  const ROWS = [-19, -11, -3, 5];

  it.each(SHIP_ORDER)('%s is safe in every lane', (ship) => {
    for (const x of [-14, -6, 2, 10, 18]) {
      const w = play((d) => d.barrage(COLUMNS), { ship });
      w.player.x = w.player.px = x;
      expect(hurt(steps(w, 3)), `between the columns at ${x}`).toBe(false);
    }
    for (const z of [-15, -7, 1]) {
      const w = play((d) => d.barrage(ROWS, { rows: true }), { ship });
      w.player.z = w.player.pz = z;
      expect(hurt(steps(w, 3)), `between the rows at ${z}`).toBe(false);
    }
  });

  it('hit whoever stays on a line, but only after the warning', () => {
    for (const difficulty of DIFFICULTIES) {
      const columns = play((d) => d.barrage(COLUMNS), { difficulty });
      columns.player.x = columns.player.px = 6;
      expect(hurt(steps(columns, 0.95)), difficulty).toBe(false);
      expect(hurt(steps(columns, 1.6)), difficulty).toBe(true);

      const rows = play((d) => d.barrage(ROWS, { rows: true }), { difficulty });
      rows.player.z = rows.player.pz = -3;
      expect(hurt(steps(rows, 0.95)), difficulty).toBe(false);
      expect(hurt(steps(rows, 1.6)), difficulty).toBe(true);
    }
  });

  it('leave enough time to get from any place to the next lane', () => {
    // The slowest ship, starting on a line, without a dash.
    const w = play((d) => d.barrage(COLUMNS), { ship: 'bastion', difficulty: 'eclipse' });
    w.player.x = w.player.px = 6;
    const events = steps(w, 3, (world) => ({ ...idleInput(), moveX: world.player.x < 9.6 ? 1 : 0 }));
    expect(hurt(events)).toBe(false);
  });
});
