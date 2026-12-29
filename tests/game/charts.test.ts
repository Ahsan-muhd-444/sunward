import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import { newProfile, type Profile } from '@/game/profile';
import {
  brokenShell,
  chartOf,
  CHARTS,
  goal,
  HOLE,
  LIGHT,
  RAYS,
  STOPS,
  SUN,
  waits,
  WAYS,
  type Point,
} from '@/ui/screens/charts';

const record = { cleared: true, rank: 'B', score: 1, time: 200, difficulty: 'medium' } as const;
const cleared = (count: number): Profile => ({
  ...newProfile(),
  sectors: Object.fromEntries(SECTOR_ORDER.slice(0, count).map((id) => [id, { ...record }])),
  finished: count >= 5,
  starsBack: count >= 10,
});
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

describe('the two star charts', () => {
  it('show every sector once, five around the sun and five beyond it, in the order of the story', () => {
    expect([...CHARTS.sun, ...CHARTS.hole]).toEqual(SECTOR_ORDER);
    expect(CHARTS.sun).toHaveLength(5);
    for (const chart of ['sun', 'hole'] as const) for (const id of CHARTS[chart]) expect(chartOf(id), id).toBe(chart);
  });

  it('lead from left to right', () => {
    for (const stops of Object.values(CHARTS)) {
      const xs = stops.map((id) => STOPS[id].x);
      expect(xs).toEqual([...xs].sort((a, b) => a - b));
    }
  });

  it('leave room for the picture and the name of every planet', () => {
    for (const stops of Object.values(CHARTS)) {
      stops.forEach((a, i) => {
        for (const b of stops.slice(i + 1)) expect(apart(STOPS[a], STOPS[b]), `${a} and ${b}`).toBeGreaterThan(230);
      });
    }
    for (const id of CHARTS.sun) expect(apart(STOPS[id], SUN), id).toBeGreaterThan(SUN.r + 100);
    for (const id of CHARTS.hole) {
      // The sun stands half hidden behind the left edge.
      expect(apart(STOPS[id], { ...SUN, x: 0 }), id).toBeGreaterThan(SUN.r + 100);
      expect(apart(STOPS[id], HOLE), id).toBeGreaterThan(HOLE.r + 100);
    }
  });

  it('beyond the sun: light runs through every planet, comes from the left and falls into the hole', () => {
    for (const id of CHARTS.hole) {
      const line = RAYS[id]!;
      const near = Math.min(...line.map((p) => apart(p, STOPS[id])));
      expect(near, id).toBeLessThan(1);
      expect(line[0]!.x, id).toBeLessThanOrEqual(0);
      expect(apart(line[line.length - 1]!, HOLE), id).toBeLessThan(HOLE.r);
      // Smooth: no step is long, and no corner is sharp.
      for (let i = 1; i < line.length; i++) expect(apart(line[i - 1]!, line[i]!), id).toBeLessThan(40);
    }
  });

  it('beyond the sun: no two planets lie on the same light, so the one that is chosen can be seen', () => {
    const starts = CHARTS.hole.map((id) => RAYS[id]![0]!.y).sort((a, b) => a - b);
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThan(20);
    for (const line of LIGHT) expect(line.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });

  it('have one piece of the way for every sector, and one that leads on from the last', () => {
    expect(WAYS.sun).toHaveLength(6);
    expect(WAYS.hole).toHaveLength(6);
    expect(new Set([...WAYS.sun, ...WAYS.hole]).size).toBe(12);
  });
});

describe('the way from one chart to the other', () => {
  it('leads to the sector that comes next, if it is over there', () => {
    expect(goal(cleared(2), 'sun')).toBe('foundry');
    expect(goal(cleared(5), 'hole')).toBe('wake');
    expect(goal(cleared(8), 'hole')).toBe('glass');
  });

  it('leads to the planet next to the edge otherwise', () => {
    expect(goal(cleared(2), 'hole')).toBe('wake');
    expect(goal(cleared(8), 'sun')).toBe('corona');
    expect(goal(cleared(10), 'sun')).toBe('corona');
  });

  it('is lit up while the next sector waits on the other side', () => {
    const lit = (p: Profile): string[] => (['sun', 'hole'] as const).filter((chart) => waits(p, chart));
    expect(lit(cleared(4))).toEqual(['sun']);
    expect(lit(cleared(5))).toEqual(['hole']);
    expect(lit(cleared(9))).toEqual(['hole']);
    expect(lit(cleared(10))).toEqual([]);
  });
});

describe('the shell around the sun', () => {
  it('loses a part for each of the first five sectors, and nothing for the others', () => {
    expect([0, 1, 4, 5, 6, 10].map((n) => brokenShell(cleared(n)))).toEqual([0, 1, 4, 5, 5, 5]);
  });
});
