import { SECTOR_ORDER } from '@/content/sectors';
import { nextSector, type Profile } from '@/game/profile';
import type { SectorId } from '@/sim/types';

/**
 * The plan of the star chart. There are two charts, side by side, and the sun stands on the border between them: half
 * hidden behind the right edge of the first one and behind the left edge of the second one, where the way goes on to
 * the black hole. Each of them is drawn on 1600 x 600 units.
 */
export type ChartId = 'sun' | 'hole';

export interface Point {
  x: number;
  y: number;
}

export const W = 1600;
export const H = 600;
export const SUN = { x: W, y: 262, r: 262 };
export const HOLE = { x: W, y: 262, r: 96 };

export const CHARTS: Record<ChartId, readonly SectorId[]> = {
  sun: SECTOR_ORDER.slice(0, 5),
  hole: SECTOR_ORDER.slice(5),
};

/** The planet that stands next to the border. */
export const EDGE: Record<ChartId, SectorId> = { sun: CHARTS.sun[4]!, hole: CHARTS.hole[0]! };

export const chartOf = (id: SectorId): ChartId => (CHARTS.sun.includes(id) ? 'sun' : 'hole');

/** Distance from the sun, and the angle on the orbit in degrees. */
const ORBIT: Partial<Record<SectorId, [number, number]>> = {
  rime: [1382, 2.6],
  tempest: [1118, -4.4],
  foundry: [868, 6],
  cinder: [626, -7],
  corona: [398, 13],
};

export const orbitOf = (id: SectorId): number => ORBIT[id]?.[0] ?? 0;

const onOrbit = (id: SectorId): Point => {
  const [r, deg] = ORBIT[id]!;
  const a = (deg * Math.PI) / 180;
  return { x: SUN.x - Math.cos(a) * r, y: SUN.y + Math.sin(a) * r };
};

export const STOPS: Record<SectorId, Point> = {
  rime: onOrbit('rime'),
  tempest: onOrbit('tempest'),
  foundry: onOrbit('foundry'),
  cinder: onOrbit('cinder'),
  corona: onOrbit('corona'),
  wake: { x: 424, y: 326 },
  beacon: { x: 622, y: 160 },
  nest: { x: 822, y: 350 },
  glass: { x: 1018, y: 160 },
  horizon: { x: 1230, y: 346 },
};

// ---------------------------------------------------------------- light that falls into the hole

/** Where the light flows. Far away it goes to the right. The closer it gets, the more it is pulled in and around. */
const flow = ({ x, y }: Point): Point => {
  const dx = HOLE.x - x;
  const dy = HOLE.y - y;
  const d = Math.hypot(dx, dy);
  const pull = 300 / d;
  const spin = pull * Math.min(4, (330 / d) ** 2);
  const vx = 1 + (dx * pull - dy * spin) / d;
  const vy = (dy * pull + dx * spin) / d;
  const v = Math.hypot(vx, vy);
  return { x: vx / v, y: vy / v };
};

/** Follows the light from a place, forwards into the hole or back to where it comes from. */
const follow = (from: Point, way: 1 | -1): Point[] => {
  const line: Point[] = [];
  let p = from;
  for (let i = 0; i < 400; i++) {
    const near = Math.hypot(HOLE.x - p.x, HOLE.y - p.y);
    if (way > 0 ? near < HOLE.r * 0.9 : p.x <= 0) break;
    const step = way * Math.min(24, 6 + near * 0.05);
    const a = flow(p);
    const b = flow({ x: p.x + (a.x * step) / 2, y: p.y + (a.y * step) / 2 });
    p = { x: p.x + b.x * step, y: p.y + b.y * step };
    line.push(p);
  }
  return line;
};

const lightThrough = (p: Point): Point[] => [...follow(p, -1).reverse(), p, ...follow(p, 1)];

/** The light that runs through each planet beyond the sun. */
export const RAYS: Partial<Record<SectorId, Point[]>> = Object.fromEntries(
  CHARTS.hole.map((id) => [id, lightThrough(STOPS[id])]),
);

/** More of it, only to look at. None of it runs through the name of a planet. */
export const LIGHT: Point[][] = [-520, -330, -190, -70, 30, 215, 620, 780, 990].map((y) => [
  { x: 0, y },
  ...follow({ x: 0, y }, 1),
]);

export const line = (points: readonly Point[]): string =>
  points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');

// ---------------------------------------------------------------- the way

/** A smooth curve through all stops, one piece for each leg of the trip. */
export const curve = (stops: readonly Point[]): string[] =>
  stops.slice(1).map((to, i) => {
    const from = stops[i]!;
    const before = stops[i - 1] ?? from;
    const after = stops[i + 2] ?? to;
    const k = 1 / 6;
    return `M${from.x} ${from.y}C${from.x + (to.x - before.x) * k} ${from.y + (to.y - before.y) * k} ${to.x - (after.x - from.x) * k} ${to.y - (after.y - from.y) * k} ${to.x} ${to.y}`;
  });

/** One piece leads to each planet, and the last one leads on. */
export const WAYS: Record<ChartId, string[]> = {
  sun: curve([{ x: -420, y: 60 }, ...CHARTS.sun.map((id) => STOPS[id]), { x: SUN.x - SUN.r, y: SUN.y + 30 }]),
  hole: [
    ...curve([{ x: 0, y: SUN.y }, ...CHARTS.hole.map((id) => STOPS[id]), follow(STOPS.horizon, 1)[9]!]).slice(0, 5),
    line([STOPS.horizon, ...follow(STOPS.horizon, 1)]),
  ],
};

// ---------------------------------------------------------------- rules

/** Where one gets to on the other chart: to the sector that comes next, or to the planet next to the border. */
export const goal = (p: Profile, chart: ChartId): SectorId => {
  const next = nextSector(p);
  return chartOf(next) === chart ? next : EDGE[chart];
};

/** Whether the sector that comes next is on this chart. */
export const waits = (p: Profile, chart: ChartId): boolean => {
  const next = nextSector(p);
  return chartOf(next) === chart && !p.sectors[next]?.cleared;
};

/** How many parts of the shell around the sun are gone. */
export const brokenShell = (p: Profile): number => CHARTS.sun.filter((id) => p.sectors[id]?.cleared).length;
