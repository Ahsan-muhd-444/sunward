import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import { SHIP_ORDER } from '@/content/ships';
import type { Script } from '@/core/script';
import { Bot, idleInput } from '@/sim/bot';
import { ARENA, STEP } from '@/sim/config';
import { damageEnemy } from '@/sim/damage';
import { Director } from '@/sim/director';
import type { SimEvent } from '@/sim/events';
import { shoot } from '@/sim/guns';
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
const DIFFICULTIES: DifficultyId[] = ['easy', 'medium', 'hard'];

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

describe('a storm of rocks', () => {
  const storm = (x: number, seed: number): number => {
    const w = play((d) => d.rocks(12, 3, { sizes: [3, 5, 3, 0], speed: [16, 23] }), { seed });
    let hits = 0;
    steps(w, 18, () => {
      // Unbreakable, so that every single rock counts.
      w.player.x = x;
      w.player.vx = 0;
      return idleInput();
    }).forEach((e) => {
      if (e.t === 'shieldHit' || e.t === 'hullHit') hits++;
    });
    return hits;
  };

  it.each([-18, -11, -4, 0, 4, 11, 18])('has no quiet corner: at %d every storm finds the ship', (x) => {
    for (let seed = 1; seed <= 6; seed++) expect(storm(x, seed), `seed ${seed}`).toBeGreaterThanOrEqual(3);
  });
});

describe('mines on a string', () => {
  const still = (w: World): World => {
    w.player.invuln = 1;
    return w;
  };
  const rise = (script: (d: Director) => Script, difficulty: DifficultyId = 'medium'): World => {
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
    const w = play((d) => d.barrage(COLUMNS), { ship: 'bastion', difficulty: 'hard' });
    w.player.x = w.player.px = 6;
    const events = steps(w, 3, (world) => ({ ...idleInput(), moveX: world.player.x < 9.6 ? 1 : 0 }));
    expect(hurt(events)).toBe(false);
  });
});

/** Flies to a place as fast as the ship can, without a dash. */
const towards = (w: World, x: number): ReturnType<typeof idleInput> => {
  const d = x - w.player.x;
  return { ...idleInput(), moveX: Math.abs(d) < 0.3 ? 0 : Math.sign(d) };
};
/** The worst case: the slowest ship in the hottest sector on the highest difficulty. */
const WORST: RunOptions = { ship: 'bastion', difficulty: 'hard', sector: SECTOR_ORDER.at(-1)! };

describe('comets', () => {
  it('a thin line shows each one before it comes, and the line itself never burns', () => {
    const w = play((d) => d.comets(4, { gap: 0.5 }));
    let lines = 0;
    const events = steps(w, 5, () => {
      lines = Math.max(lines, w.beams.count);
      w.player.invuln = 1;
      return idleInput();
    });
    expect(lines).toBeGreaterThan(1);
    expect(events.filter((e) => e.t === 'beamWarn')).toHaveLength(4);
    expect(events.some((e) => e.t === 'beamFire')).toBe(false);
    expect(w.beams.count).toBe(0);
  });

  it('hits whoever stays on the line, but not during the first second', () => {
    for (const difficulty of DIFFICULTIES) {
      const w = play((d) => d.comets(1), { difficulty });
      expect(hurt(steps(w, 1)), difficulty).toBe(false);
      expect(hurt(steps(w, 3)), difficulty).toBe(true);
    }
  });

  it('even the slowest ship can step aside in time', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const w = play((d) => d.comets(1), { ...WORST, seed });
      expect(hurt(steps(w, 4, () => towards(w, 7))), `seed ${seed}`).toBe(false);
    }
  });
});

describe('cross traffic', () => {
  it('never flies into the picture right next to the ship', () => {
    for (const x of [-16, 16]) {
      const w = play((d) => d.traffic(6, 3));
      const seen = new Set<number>();
      for (let t = 0; t < 7; t += 0.1) {
        steps(w, 0.1, () => {
          Object.assign(w.player, { x, invuln: 1 });
          return idleInput();
        });
        w.rocks.forEach((r) => {
          if (r.by === 'traffic' && !seen.has(r.id)) expect(Math.sign(r.vx)).toBe(Math.sign(x));
          seen.add(r.id);
        });
      }
      expect(seen.size).toBeGreaterThan(5);
    }
  });

  it('comes from both sides', () => {
    const w = play((d) => d.traffic(6, 3));
    const sides = new Set<number>();
    steps(w, 6, () => {
      w.player.invuln = 1;
      w.rocks.forEach((r) => sides.add(Math.sign(r.vx)));
      return idleInput();
    });
    expect([...sides].sort()).toEqual([-1, 1]);
  });

  it('there is no place to hide from it', () => {
    for (const x of [-18, 0, 18]) {
      for (const z of [-20, -8, 5]) {
        const w = play((d) => d.traffic(14, 3.5));
        w.player.x = w.player.px = x;
        w.player.z = w.player.pz = z;
        expect(hurt(steps(w, 20)), `at ${x}, ${z}`).toBe(true);
      }
    }
  });
});

describe('bolts', () => {
  it('strike where the ship is, so standing still never works', () => {
    const w = play((d) => d.bolts(1));
    w.player.x = w.player.px = -11;
    expect(hurt(steps(w, 0.7))).toBe(false);
    expect(hurt(steps(w, 1))).toBe(true);
  });

  it.each(SHIP_ORDER)('a %s that watches the lines and keeps moving gets away from nearly all of them', (ship) => {
    for (const difficulty of ['medium', 'hard'] as const) {
      let hits = 0;
      let bolts = 0;
      for (let x = -16; x <= 16; x += 2) {
        const w = play((d) => d.bolts(12), { ...WORST, ship, difficulty });
        w.player.x = w.player.px = x;
        const pilot = new Bot();
        for (let i = 0; i < 8 / STEP; i++) {
          const events = steps(w, STEP, { ...pilot.think(w), nova: false });
          bolts += events.filter((e) => e.t === 'beamFire').length;
          if (hurt(events)) hits++;
        }
      }
      expect(bolts).toBe(17 * 12);
      // The autopilot slips about once in eighty bolts. If there was no way out, it would be far more often.
      expect(hits, difficulty).toBeLessThanOrEqual(6);
    }
  });
});

describe('the press', () => {
  const lane = (w: World): number => (w.beams.items[0]!.x + w.beams.items[1]!.x) / 2;

  it.each(SHIP_ORDER)('leaves a lane that a %s can follow, even in the last sector', (ship) => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = play((d) => d.press(7), { ...WORST, ship, seed });
      const events = steps(w, 10, () => (w.beams.count === 2 ? towards(w, lane(w)) : idleInput()));
      expect(hurt(events), `seed ${seed}`).toBe(false);
      expect(w.beams.count).toBe(0);
    }
  });

  it('burns whoever does not move', () => {
    for (const x of [-17, -9, 0, 9, 17]) {
      const w = play((d) => d.press(7));
      w.player.x = w.player.px = x;
      expect(hurt(steps(w, 1.1)), `too early at ${x}`).toBe(false);
      expect(hurt(steps(w, 9)), `at ${x}`).toBe(true);
    }
  });
});

describe('the sweeping light', () => {
  it('reaches every place, so nobody can wait it out', () => {
    for (const x of [-19, -6, 8, 19]) {
      for (const z of [-22, 5]) {
        const w = play((d) => d.sweep());
        w.player.x = w.player.px = x;
        w.player.z = w.player.pz = z;
        expect(hurt(steps(w, 9)), `at ${x}, ${z}`).toBe(true);
      }
    }
  });

  it.each(SHIP_ORDER)('one dash takes a %s through it', (ship) => {
    for (const mirror of [false, true]) {
      const w = play((d) => d.sweep({ mirror }), { ...WORST, ship });
      let dashed = false;
      const events = steps(w, 9, () => {
        const b = w.beams.count > 0 ? w.beams.items[0]! : null;
        if (!b || b.age < b.warm || dashed) return idleInput();
        // Distance from the middle of the beam, measured along the way the light comes from.
        const x = b.x + Math.tan(b.heading) * (w.player.z - b.z);
        if (Math.abs(x - w.player.x) > 4.5) return idleInput();
        dashed = true;
        return { ...idleInput(), moveX: Math.sign(x - w.player.x), dash: true };
      });
      expect(dashed).toBe(true);
      expect(hurt(events), mirror ? 'mirrored' : 'normal').toBe(false);
    }
  });
});

describe('the stream', () => {
  it('carries a ship along that does nothing, and lets go again', () => {
    const w = emptyRun();
    new Director(w).stream(2, -6);
    steps(w, 2);
    const after = w.player.x;
    expect(after).toBeLessThan(-7);
    expect(after).toBeGreaterThan(-12);
    steps(w, 2);
    const rest = w.player.x;
    steps(w, 1);
    expect(w.player.x).toBeCloseTo(rest, 1);
  });

  it.each(SHIP_ORDER)('a %s can fly against it', (ship) => {
    const w = emptyRun({ ship });
    new Director(w).stream(3, -7, -5);
    steps(w, 1);
    const { x, z } = w.player;
    steps(w, 1, { ...idleInput(), moveX: 1, moveZ: 0.4 });
    expect(w.player.x).toBeGreaterThan(x + 6);
    expect(w.player.z).toBeGreaterThan(z);
  });

  it('never pushes a ship out of the arena', () => {
    const w = emptyRun();
    new Director(w).stream(9, 9, -9);
    steps(w, 9);
    expect(w.player.x).toBeLessThanOrEqual(19);
    expect(w.player.z).toBeGreaterThanOrEqual(-24);
  });
});

describe('rocks that fall upwards', () => {
  it('come from behind the ship, along a line that shows up first, and leave at the top', () => {
    const w = play((d) => d.fallers(6));
    const seen = new Map<number, number>();
    let lines = 0;
    steps(w, 11, (x) => {
      x.player.invuln = 1;
      x.player.x = Math.sin(x.time) * 9;
      lines = Math.max(lines, x.beams.count);
      x.rocks.forEach((r) => {
        if (seen.has(r.id)) return;
        seen.set(r.id, x.time);
        // Behind the ship, out of sight, and there is a line for it.
        expect(r.z).toBeGreaterThan(14);
        expect(r.vz).toBeLessThan(0);
        expect(x.beams.items.slice(0, x.beams.count).some((b) => Math.abs(b.x - r.x) < 1 && b.age > 0.6)).toBe(true);
      });
      return idleInput();
    });
    expect(seen.size).toBe(6);
    expect(lines).toBeGreaterThan(0);
    expect(w.rocks.count).toBe(0);
  });

  it.each(SHIP_ORDER.flatMap((ship) => DIFFICULTIES.map((d) => [ship, d] as [ShipId, DifficultyId])))(
    'a %s gets away from them on %s, even in the last sector',
    (ship, difficulty) => {
      let hits = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const w = play((d) => d.fallers(10), { ship, difficulty, seed, sector: SECTOR_ORDER.at(-1)! });
        const bot = new Bot(1);
        hits += steps(w, 12, (x) => bot.think(x)).filter((e) => e.t === 'shieldHit' || e.t === 'hullHit').length;
      }
      expect(hits).toBeLessThanOrEqual(1);
    },
  );
});

describe('threads of light', () => {
  const threads = (w: World): number[] => w.beams.items.slice(0, w.beams.count).map((b) => b.x);

  it.each([
    [4, 5.5],
    [5, 4.2],
  ])('%i of them sway together and never leave less room than a ship needs', (count, sway) => {
    for (const sector of [SECTOR_ORDER[5]!, SECTOR_ORDER.at(-1)!]) {
      const w = play((d) => d.threads(8, { count, sway }), { sector });
      let least = 99;
      let wall = 99;
      let fastest = 0;
      let last: number[] = [];
      const reached = new Set<number>();
      steps(w, 9, () => {
        w.player.invuln = 1;
        const xs = threads(w);
        if (xs.length === last.length)
          xs.forEach((x, i) => (fastest = Math.max(fastest, Math.abs(x - last[i]!) * 120)));
        last = xs;
        const line = xs.slice().sort((a, b) => a - b);
        for (let i = 1; i < line.length; i++) least = Math.min(least, line[i]! - line[i - 1]!);
        if (line.length > 0) wall = Math.min(wall, ARENA.halfW + line[0]!, ARENA.halfW - line.at(-1)!);
        for (const x of line) reached.add(Math.round(x));
        return idleInput();
      });
      expect(least).toBeGreaterThan(4.3);
      // Nobody is ever pressed against the wall.
      expect(wall).toBeGreaterThan(2.6);
      // Slower than the slowest ship.
      expect(fastest).toBeGreaterThan(5);
      expect(fastest).toBeLessThan(12);
      // Apart from the corners there is no place that all of them leave alone.
      for (let x = -15; x <= 15; x++) expect(reached.has(x), `nothing comes to ${x}`).toBe(true);
    }
  });

  it.each(SHIP_ORDER)('a %s that goes where its lane goes is safe, even in the last sector', (ship) => {
    for (const from of [-13, -4, 6, 12]) {
      const w = play((d) => d.threads(7), { ...WORST, ship });
      w.player.x = w.player.px = from;
      let lane = -1;
      const events = steps(w, 10, () => {
        const xs = threads(w);
        if (xs.length < 2) return idleInput();
        if (lane < 0) {
          const middle = (i: number): number => Math.abs((xs[i]! + xs[i + 1]!) / 2 - from);
          lane = xs.slice(1).reduce((best, _, i) => (middle(i) < middle(best) ? i : best), 0);
        }
        return towards(w, (xs[lane]! + xs[lane + 1]!) / 2);
      });
      expect(hurt(events), `from ${from}`).toBe(false);
      expect(w.beams.count).toBe(0);
    }
  });

  it('burn whoever stays where they are, but not before one has seen them move', () => {
    for (const x of [-14, -11, 0, 7, 14]) {
      const w = play((d) => d.threads(8));
      w.player.x = w.player.px = x;
      expect(hurt(steps(w, 1.2)), `too early at ${x}`).toBe(false);
      expect(hurt(steps(w, 8)), `at ${x}`).toBe(true);
    }
  });
});

describe('the beat', () => {
  it('sends rays from one point, and all of them burn at the same time', () => {
    const w = play((d) => d.beat(4));
    const at: number[] = [];
    steps(w, 7, () => {
      w.player.invuln = 1;
      return idleInput();
    });
    const v = play((d) => d.beat(4));
    const events: { t: number; n: number }[] = [];
    for (let i = 0; i < 840; i++) {
      v.player.invuln = 1;
      const fired = steps(v, STEP, () => ({ ...idleInput(), moveX: Math.sin(v.time * 2) })).filter(
        (e) => e.t === 'beamFire',
      );
      if (fired.length) events.push({ t: v.time, n: fired.length });
      v.beams.forEach((b) => at.push(b.x, b.z));
    }
    expect(events).toHaveLength(4);
    for (const e of events) expect(e.n).toBeGreaterThanOrEqual(5);
    // One place, and far behind the top edge.
    expect(new Set(at.filter((_, i) => i % 2 === 0)).size).toBe(1);
    expect(new Set(at.filter((_, i) => i % 2 === 1)).size).toBe(1);
    expect(at[1]).toBeLessThan(-70);
    // As regular as a clock.
    const gaps = events.slice(1).map((e, i) => e.t - events[i]!.t);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.05);
  });

  it('shows the next rays as soon as the last ones burn', () => {
    const w = play((d) => d.beat(5));
    let dark = 0;
    steps(w, 4.2, () => {
      w.player.invuln = 1;
      if (w.time > 0.1 && w.beams.items.slice(0, w.beams.count).every((b) => b.age >= b.warm)) dark += STEP;
      return idleInput();
    });
    expect(dark).toBeLessThan(0.12);
  });

  it('finds whoever stands still, wherever that is', () => {
    for (const x of [-18, -9, 0, 5, 18])
      for (const z of [-20, 4]) {
        const w = play((d) => d.beat(2));
        w.player.x = w.player.px = x;
        w.player.z = w.player.pz = z;
        expect(hurt(steps(w, 3)), `at ${x}, ${z}`).toBe(true);
      }
  });

  it('can speed up', () => {
    const w = play((d) => d.beat(8, { rush: 0.6 }));
    const times: number[] = [];
    for (let i = 0; i < 1200; i++) {
      w.player.invuln = 1;
      if (steps(w, STEP).some((e) => e.t === 'beamFire')) times.push(w.time);
    }
    expect(times).toHaveLength(8);
    const gaps = times.slice(1).map((t, i) => t - times[i]!);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]!).toBeLessThan(gaps[i - 1]! + 0.01);
    expect(gaps.at(-1)! / gaps[0]!).toBeLessThan(0.75);
  });
});

describe('walls of glass', () => {
  it('send every shot back once, and nothing gets lost on the way', () => {
    for (const side of [-1, 1]) {
      const w = play(function* (d) {
        d.mirrors(9);
        yield 0;
      });
      steps(w, STEP);
      // Flies away from the middle, a little downwards.
      const s = w.shootHostile('orb', side * 12, -20, Math.PI + side * 1.1, 12)!;
      const { vx, vz } = s;
      let far = 0;
      const events = steps(w, 1.6, () => {
        w.player.invuln = 1;
        far = Math.max(far, Math.abs(s.x));
        return idleInput();
      });
      expect(Math.sign(vx)).toBe(side);
      expect(events.filter((e) => e.t === 'glassHit')).toHaveLength(1);
      expect(far).toBeLessThan(21.5);
      expect(far).toBeGreaterThan(19.5);
      expect(s.vx).toBeCloseTo(-vx, 5);
      expect(s.vz).toBeCloseTo(vz, 5);
      // It also looks into its new direction.
      expect(-Math.sin(s.heading) * 12).toBeCloseTo(s.vx / (Math.hypot(vx, vz) / 12), 3);
      // The second time it is gone for good.
      steps(w, 7, () => ((w.player.invuln = 1), idleInput()));
      expect(w.hostile.count).toBe(0);
    }
  });

  it('stand for a while, and then shots fly out again', () => {
    const w = play(function* (d) {
      d.mirrors(1);
      yield 0;
    });
    expect(steps(w, 1.2).filter((e) => e.t === 'glassUp')).toHaveLength(1);
    expect(w.glass.left).toBe(0);
    w.shootHostile('orb', 12, -20, Math.PI + 1.1, 12);
    expect(steps(w, 2).some((e) => e.t === 'glassHit')).toBe(false);
  });

  it('also send back what the ship fires', () => {
    const w = play(function* (d) {
      d.mirrors(9);
      yield 0;
    });
    w.player.x = w.player.px = 16;
    steps(w, STEP);
    const s = shoot(w, { kind: 'bolt', x: 19, z: 0, heading: -0.5, speed: 60, dmg: 1, r: 0.3, life: 2 })!;
    expect(s.vx).toBeGreaterThan(0);
    steps(w, 0.2);
    expect(s.vx).toBeLessThan(0);
  });
});

describe('the tide', () => {
  it('pulls to one side and then to the other, and then it is over', () => {
    const w = play((d) => d.tide(8, { period: 2 }));
    const pulls: number[] = [];
    steps(w, 10, () => {
      const side = Math.abs(w.stream.x) > 3 ? Math.sign(w.stream.x) : 0;
      if (side !== 0 && side !== pulls.at(-1)) pulls.push(side);
      return idleInput();
    });
    expect(pulls).toHaveLength(4);
    for (let i = 1; i < pulls.length; i++) expect(pulls[i]).toBe(-pulls[i - 1]!);
    expect(Math.abs(w.stream.x)).toBeLessThan(0.5);
  });

  it.each(SHIP_ORDER)('is weaker than the engines of a %s', (ship) => {
    const w = play((d) => d.tide(6, { period: 3 }), { ...WORST, ship });
    let away = 0;
    steps(w, 6, () => {
      away = Math.max(away, Math.abs(w.player.x));
      return towards(w, 0);
    });
    expect(away).toBeLessThan(2.5);
  });
});
