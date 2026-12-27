import type { FlightPath } from '@/sim/types';

type Point = readonly [x: number, y: number, z: number];

const SAMPLES = 72;

/**
 * Builds a smooth curve through the given points and samples it at even distances,
 * so a ship following it keeps a constant speed.
 */
export const buildPath = (points: readonly Point[]): FlightPath => {
  const raw: number[] = [];
  const at = (i: number): Point => points[Math.max(0, Math.min(points.length - 1, i))]!;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < 24; s++) {
      const t = s / 24;
      for (let k = 0; k < 3; k++) {
        const a = p0[k]!;
        const b = p1[k]!;
        const c = p2[k]!;
        const d = p3[k]!;
        // Catmull-Rom spline
        raw.push(
          0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t),
        );
      }
    }
  }
  raw.push(...at(points.length - 1));

  const n = raw.length / 3;
  const cumulative = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const dx = raw[i * 3]! - raw[i * 3 - 3]!;
    const dy = raw[i * 3 + 1]! - raw[i * 3 - 2]!;
    const dz = raw[i * 3 + 2]! - raw[i * 3 - 1]!;
    cumulative[i] = cumulative[i - 1]! + Math.hypot(dx, dy, dz);
  }
  const length = cumulative[n - 1]!;

  const out = new Float32Array(SAMPLES * 3);
  let seg = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const want = (length * i) / (SAMPLES - 1);
    while (seg < n - 2 && cumulative[seg + 1]! < want) seg++;
    const span = cumulative[seg + 1]! - cumulative[seg]!;
    const t = span > 0 ? (want - cumulative[seg]!) / span : 0;
    for (let k = 0; k < 3; k++) {
      out[i * 3 + k] = raw[seg * 3 + k]! + (raw[seg * 3 + 3 + k]! - raw[seg * 3 + k]!) * t;
    }
  }
  return { points: out, length, count: SAMPLES };
};

/** Writes the position at `dist` along the path into `out`. */
export const samplePath = (path: FlightPath, dist: number, out: { x: number; y: number; z: number }): void => {
  const f = Math.max(0, Math.min(1, dist / path.length)) * (path.count - 1);
  const i = Math.min(path.count - 2, Math.floor(f));
  const t = f - i;
  const p = path.points;
  const a = i * 3;
  out.x = p[a]! + (p[a + 3]! - p[a]!) * t;
  out.y = p[a + 1]! + (p[a + 4]! - p[a + 1]!) * t;
  out.z = p[a + 2]! + (p[a + 5]! - p[a + 2]!) * t;
};

/**
 * Paths are written for a group that enters from the left. The spawner mirrors them.
 * Many start far below or above the fight plane, so groups climb or dive into view.
 */
export const PATHS = {
  /** Rises out of the deep on the left, sweeps past the player, leaves on the right. */
  swoop: buildPath([
    [-30, -26, -70],
    [-19, -9, -52],
    [-11, 0, -34],
    [0, 0, -18],
    [12, 0, -22],
    [24, 2, -38],
    [38, 14, -62],
  ]),
  /** Straight attack run with a slight weave. */
  dive: buildPath([
    [0, 20, -84],
    [0, 5, -62],
    [0, 0, -44],
    [4.5, 0, -24],
    [-3.5, 0, -4],
    [0, 0, 22],
  ]),
  /** Comes in from the side, turns around in front of the player, goes back out. */
  hook: buildPath([
    [-44, 8, -14],
    [-27, 1, -18],
    [-9, 0, -17],
    [3, 0, -23],
    [2, 0, -34],
    [-10, 0, -41],
    [-30, 6, -52],
    [-46, 14, -60],
  ]),
  /** Long S from side to side. */
  serpent: buildPath([
    [-12, -30, -78],
    [-15, -5, -56],
    [-9, 0, -44],
    [11, 0, -35],
    [12, 0, -25],
    [-9, 0, -16],
    [-11, 0, -6],
    [2, 0, 6],
    [6, 0, 22],
  ]),
  /** Loops once in the middle of the screen. */
  loop: buildPath([
    [-34, 10, -58],
    [-18, 0, -40],
    [-3, 0, -23],
    [8, 0, -20],
    [12, 0, -29],
    [5, 0, -38],
    [-5, 0, -32],
    [-4, 0, -21],
    [8, 0, -10],
    [26, 0, 4],
    [40, 0, 16],
  ]),
  /** Rises from below in the middle of the screen, then runs at the player. */
  breach: buildPath([
    [-6, -46, -34],
    [-7, -22, -37],
    [-7, -5, -39],
    [-4, 0, -33],
    [0, 0, -18],
    [3, 0, 0],
    [4, 0, 22],
  ]),
  /** Crosses the screen high up. */
  cross: buildPath([
    [-46, 6, -36],
    [-30, 0, -34],
    [-10, 0, -30],
    [10, 0, -32],
    [30, 0, -34],
    [46, 6, -38],
  ]),
  /** Wide arc that comes back for a second pass. */
  boomerang: buildPath([
    [-24, 24, -80],
    [-20, 4, -54],
    [-16, 0, -30],
    [-6, 0, -12],
    [8, 0, -12],
    [16, 0, -26],
    [6, 0, -40],
    [-8, 0, -30],
    [-14, 0, -10],
    [-22, 0, 8],
    [-30, 0, 22],
  ]),
} as const satisfies Record<string, FlightPath>;

export type PathId = keyof typeof PATHS;
export const PATH_IDS = Object.keys(PATHS) as PathId[];
