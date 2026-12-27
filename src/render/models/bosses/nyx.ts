import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { oval, type Kit, type Paint, type Ring, type V3 } from '../../kit';
import { P } from '../paints';
import { banded, dim, GAP, PI, TAU } from './shared';

/**
 * NYX. The Shroud itself: a hood and a torn cloak made of night, one eye behind lids with fangs, a crown of horns
 * around it, and eight arms that come out of the dark below. The front is +z. Sizes are those of the rules, before
 * BOSS_SIZE.
 */

/** Radius of the eye. */
export const EYE = 2.9;
const LID = 3.14;
const DEG = PI / 180;

/** A horn of the crown: its direction from the top in degrees, its length, and how far its tip bends upwards. */
const HORNS: [angle: number, length: number, bend: number][] = [
  [23, 1.9, 0.1],
  [45, 3.1, 0.3],
  [67, 5.0, 0.9],
  [90, 7.0, 2.7],
  [114, 6.3, 3.1],
];

const horn = (k: Kit, degrees: number, length: number, lift: number, side: number): void => {
  const a = degrees * DEG;
  // The lowest ones have to get past the cloak.
  const front = degrees > 100 ? 1.1 : 0;
  const [dx, dy] = [Math.sin(a) * side, Math.cos(a)];
  const from = 3.6;
  const at = (t: number, up: number, z: number): V3 => [
    dx * (from + length * t),
    dy * (from + length * t) + up * lift,
    z,
  ];
  const wide = 0.3 + length * 0.082;
  const n = length > 6 ? 7 : length > 4 ? 5 : length > 3 ? 4 : 2;
  banded(
    k,
    [
      at(-0.08, 0, 0.3),
      at(0.24, -0.12, -0.5 + front * 0.8),
      at(0.52, -0.06, -0.95 + front),
      at(0.8, 0.36, -0.7 + front),
      at(1, 1, 0.1 + front),
    ],
    (t) => wide * Math.sin((0.3 + t * 0.7) * PI) ** 0.9 + 0.012,
    (t) => wide * 0.8 * (1 - t) + 0.02,
    n > 4 ? [P.scarlet, P.scarlet, P.chalk] : [P.scarlet, P.chalk],
    { n, up: [0, 0, 1], inside: P.ember, gap: 0.13 },
  );
};

export const nyxCrown = (k: Kit): void => {
  k.both((s) => {
    for (const [angle, length, bend] of HORNS) horn(k, angle, length, bend, s);
  });
  // A crest over the middle of the brow
  k.cone(0.46, 2.6, P.scarlet, [0, 4.6, 0.1], [PI / 2, 0, 0], 6);
  k.cone(0.3, 1.5, P.chalk, [0, 5.3, 0.12], [PI / 2, 0, 0], 6);
  // Between the long horns are short thorns.
  k.both((s) => {
    for (const degrees of [12, 34, 56, 78.5, 101.5, 124.5, 148]) {
      const a = degrees * DEG;
      k.group([Math.sin(a) * 4.15 * s, Math.cos(a) * 4.15, 0.1], [0, 0, -a * s], () =>
        k.cone(0.24, 1.3, P.chalk, [0, 0.35, 0], [PI / 2, 0, 0], 6),
      );
    }
  });
};

/** The ring that the lids turn in. */
export const nyxSocket = (k: Kit): void => {
  const n = 14;
  for (let i = 0; i < n; i++)
    k.group([0, 0, 0], [0, 0, ((i + 0.5) / n) * TAU], () => {
      const paint = i % 2 === 0 ? P.scarlet : P.chalk;
      const half = (PI / n) * 0.9;
      const rings: Ring[] = [];
      for (let j = 0; j <= 4; j++) {
        const a = -half + (j / 4) * half * 2;
        const at = (r: number, z: number): V3 => [Math.sin(a) * r, Math.cos(a) * r, z];
        rings.push([at(3.28, 0.75), at(3.62, 0.95), at(4.02, 0.6), at(4.1, 0.05), at(3.7, -0.6), at(3.28, -0.4)]);
      }
      k.loft(rings, paint, { crease: 0.4 });
    });
  // What burns below shines through the gaps.
  k.hoop(3.68, 0.3, P.ember, [0, 0, 0.12], [PI / 2, 0, 0], 48, TAU, 8);
  // Dark behind the eye
  k.ball(3.1, GAP, [0, 0, -0.55], [1, 1, 0.8], undefined, 20);
};

/** The line where the lids meet. It hangs down in the middle, as on every eye that sleeps. In degrees. */
const seam = (a: number): number => -6 + 10 * (a / 98) ** 2;
/** Half of the gap between the lids. Through it one sees that somebody is awake in there. */
const AJAR = 2.4;

/**
 * A plate on the ball of the eye, between two heights above the seam and two directions. All angles in degrees.
 * `tip` pulls the edge in the middle towards the seam, which makes a scale out of it.
 */
const shell = (
  k: Kit,
  r: number,
  [low, high]: readonly [number, number],
  [from, to]: readonly [number, number],
  paint: Paint,
  tip = 0,
  deep = 0.16,
): void => {
  const rings: Ring[] = [];
  const steps = Math.max(4, 2 * Math.round((to - from) / 14));
  const rows = 4;
  for (let i = 0; i <= steps; i++) {
    const degrees = from + ((to - from) * i) / steps;
    const a = degrees * DEG;
    const ring: Ring = [];
    const slope = tip * Math.abs((i / steps) * 2 - 1);
    for (const [radius, dir] of [
      [r, 1],
      [r - deep, -1],
    ] as const)
      for (let j = 0; j <= rows; j++) {
        const above = low + (high - low) * (dir > 0 ? j / rows : 1 - j / rows) + slope;
        // The seam is bent, the poles are not.
        const e = (above + seam(degrees) * (1 - Math.abs(above) / 90)) * DEG;
        ring.push([Math.sin(a) * Math.cos(e) * radius, Math.sin(e) * radius, Math.cos(a) * Math.cos(e) * radius]);
      }
    rings.push(ring);
  }
  k.loft(rings, paint, { crease: 0.5 });
};

/** Lashes that are teeth. They grow out of the edge of a lid and reach over the other one. */
const fangs = (k: Kit, angles: number[], down: number, reach: number): void => {
  for (const degrees of angles) {
    const a = degrees * DEG;
    const size = Math.cos(a * 0.92) ** 0.8;
    k.group([0, 0, 0], [0, a, 0], () =>
      k.group([0, 0, 0], [-seam(degrees) * DEG, 0, 0], () =>
        k.sweep(
          [
            [0, -down * 0.62, LID + 0.02],
            [0, -down * 0.14, LID + 0.28],
            [0, down * 0.45 * reach * size, LID + 0.3],
            [0, down * reach * size, LID + 0.1],
          ],
          (t) => 0.25 * size * (1 - t) + 0.015,
          (t) => 0.21 * size * (1 - t) + 0.015,
          P.chalk,
          { up: [0, 0, 1] },
        ),
      ),
    );
  }
};

/** One lid: a rim with teeth, and rows of scales that lie over each other. `up` is 1 or -1. */
const lid = (k: Kit, up: number): void => {
  const band = (low: number, high: number): [number, number] => (up > 0 ? [low, high] : [-high, -low]);
  const all = [-180, 180] as const;
  const front = [-98, 98] as const;
  // The light in there shines through all the gaps.
  shell(k, LID - 0.05, band(AJAR, 62), front, P.emberSoft);
  shell(k, LID - 0.05, band(60, 89), all, GAP);
  shell(k, LID + 0.12, band(AJAR, 8.5), front, P.chalk, 0, 0.26);
  const deep = dim(P.scarlet, 0.62);
  const row = (r: number, low: number, high: number, n: number, wide: number, shift: number, paint: Paint): void => {
    for (let i = 0; i < n; i++) {
      const at = (i - (n - 1) / 2 + shift) * wide;
      shell(k, r, band(low, high), [at - wide / 2 + 1, at + wide / 2 - 1], paint, 9 * up);
    }
  };
  row(LID + 0.04, 10.5, 28, 7, 28, 0, P.scarlet);
  row(LID + 0.13, 26, 46, 8, 28, 0, deep);
  row(LID + 0.22, 43, 66, 7, 28, 0, P.scarlet);
  row(LID + 0.3, 62, 80, 9, 40, 0, deep);
};

export const nyxLidTop = (k: Kit): void => {
  lid(k, 1);
  fangs(k, [-70, -47, -23.5, 0, 23.5, 47, 70], -1, 1.25);
};
export const nyxLidLow = (k: Kit): void => {
  lid(k, -1);
  fangs(k, [-35.25, -11.75, 11.75, 35.25], 1, 0.95);
};

/** A joint of an arm: one unit long along +z, about one unit wide, with a blade on its back. */
export const nyxLink = (k: Kit): void => {
  k.loft(
    [
      oval(0.0, 0, 0.24, 0.24, 0.24, 2.6, 10),
      oval(0.12, 0, 0.5, 0.4, 0.38, 2.8, 10),
      oval(0.46, 0, 0.44, 0.42, 0.36, 2.6, 10),
      oval(0.8, 0, 0.27, 0.27, 0.26, 2.4, 10),
    ],
    P.scarlet,
  );
  k.tube(0.2, 0.2, 0.4, P.ember, [0, 0, 0.88], [0, 0, 0], 8);
  k.sweep(
    [
      [0, 0.32, 0.62],
      [0, 0.62, 0.4],
      [0, 0.98, -0.12],
    ],
    (t) => 0.22 * (1 - t) + 0.01,
    (t) => 0.1 * (1 - t) + 0.01,
    P.chalk,
    { up: [1, 0, 0] },
  );
  k.both((s) => k.cone(0.12, 0.52, P.chalk, [s * 0.6, 0.02, 0.1], [0, s * -(PI / 2 + 0.6), 0], 5));
};

/** The hand at the end of an arm: a burning palm between three talons. It points to +z. */
export const nyxTip = (k: Kit): void => {
  k.ball(0.95, P.scarlet, [0, 0, -0.6], [1, 1, 0.9], undefined, 18);
  k.hoop(0.93, 0.16, P.chalk, [0, 0, -0.16], [PI / 2, 0, 0], 28);
  // A light that it took from somebody
  k.ball(0.78, P.ember, [0, 0, 0], [1, 1, 0.66], undefined, 18);
  k.ball(0.44, P.core, [0, 0, 0.3], [1, 1, 0.75], undefined, 14);
  for (let i = 0; i < 3; i++)
    k.group([0, 0, 0], [0, 0, (i / 3) * TAU], () => {
      banded(
        k,
        [
          [0, 0.7, -0.75],
          [0, 1.5, -0.35],
          [0, 2.0, 0.55],
          [0, 1.72, 1.75],
        ],
        (t) => 0.34 * Math.sin((0.35 + t * 0.65) * PI) + 0.01,
        (t) => 0.3 * (1 - t) + 0.02,
        [P.scarlet, P.chalk],
        { n: 2, up: [1, 0, 0] },
      );
      k.group([0, 0, 0], [0, 0, PI / 3], () => k.cone(0.2, 0.75, P.chalk, [0, 1.15, -0.35], [PI / 2, 0, 0], 6));
    });
};

// ---------------------------------------------------------------- The cloak

/**
 * The cloth begins behind the ring around the eye, goes over the head and falls down behind it. In front a gap
 * stays open.
 */
export const CLOAK_ANGLE = 2.86;
const ACROSS = 150;
const ALONG = 36;

/** The way of the cloth from the ring to the hem, for some directions: over the head, over the shoulder, in front. */
const WAYS: [turn: number, way: V3[]][] = [
  [
    0,
    [
      [0, 3.7, -1.3],
      [0, 4.7, -2.4],
      [0, 1.6, -5.4],
      [0, -4.6, -6.0],
      [0, -10.6, -6.2],
    ],
  ],
  [
    0.95,
    [
      [3.15, 2.15, -0.75],
      [4.5, 3.0, -1.9],
      [7.0, 0.2, -4.6],
      [8.4, -5.0, -5.2],
      [9.4, -10.4, -5.4],
    ],
  ],
  [
    1.75,
    [
      [3.85, -0.65, 0.3],
      [5.6, -0.9, -0.6],
      [8.8, -3.0, -1.8],
      [11.4, -6.4, -2.4],
      [13.6, -10.0, -2.6],
    ],
  ],
  [
    2.4,
    [
      [2.65, -2.7, 1.0],
      [3.9, -3.8, 1.2],
      [5.8, -5.6, 1.3],
      [7.8, -7.8, 1.0],
      [9.8, -10.4, 0.6],
    ],
  ],
  [
    CLOAK_ANGLE,
    [
      [1.1, -3.55, 1.25],
      [1.35, -4.6, 1.9],
      [1.7, -6.2, 2.2],
      [2.2, -8.2, 1.9],
      [2.8, -10.6, 1.3],
    ],
  ],
];

/** The place of the cloth: `a` is the direction around the eye, `s` runs from the ring (0) to the hem (1). */
export const cloakAt = (a: number, s: number, out: Vector3): Vector3 => {
  const turn = Math.min(CLOAK_ANGLE, Math.abs(a));
  let i = 0;
  while (i < WAYS.length - 2 && turn > WAYS[i + 1]![0]) i++;
  const [t0, from] = WAYS[i]!;
  const [t1, to] = WAYS[i + 1]!;
  const k = (turn - t0) / (t1 - t0);
  const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
  // A curve through five points with even steps
  const x = Math.min(0.99999, Math.max(0, s)) * 4;
  const j = Math.floor(x);
  const f = x - j;
  const point = (n: number, axis: number): number => {
    const c = Math.min(4, Math.max(0, n));
    return from[c]![axis]! + (to[c]![axis]! - from[c]![axis]!) * e;
  };
  const along = (axis: number): number => {
    const [p0, p1, p2, p3] = [point(j - 1, axis), point(j, axis), point(j + 1, axis), point(j + 2, axis)];
    return (
      0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)
    );
  };
  return out.set(along(0) * Math.sign(a || 1), along(1), along(2));
};

let cloak: BufferGeometry | null = null;

/** The cloth with everything its shader needs to wave and to know which way it faces. */
export const cloakGeometry = (): BufferGeometry => {
  if (cloak) return cloak;
  const count = (ACROSS + 1) * (ALONG + 1);
  const [place, across, along, uv] = [3, 3, 3, 2].map((n) => new Float32Array(count * n)) as [
    Float32Array,
    Float32Array,
    Float32Array,
    Float32Array,
  ];
  const [p, q, r] = [new Vector3(), new Vector3(), new Vector3()];
  const h = 0.01;
  let n = 0;
  for (let i = 0; i <= ACROSS; i++)
    for (let j = 0; j <= ALONG; j++) {
      const a = (-1 + (2 * i) / ACROSS) * CLOAK_ANGLE;
      const s = j / ALONG;
      cloakAt(a, s, p).toArray(place, n * 3);
      cloakAt(a + h, s, q).sub(cloakAt(a - h, s, r));
      q.divideScalar(2 * h).toArray(across, n * 3);
      cloakAt(a, Math.min(1, s + h), q).sub(cloakAt(a, Math.max(0, s - h), r));
      q.divideScalar(Math.min(1, s + h) - Math.max(0, s - h)).toArray(along, n * 3);
      uv.set([a, s], n * 2);
      n++;
    }
  const index: number[] = [];
  for (let i = 0; i < ACROSS; i++)
    for (let j = 0; j < ALONG; j++) {
      const a = i * (ALONG + 1) + j;
      const b = a + ALONG + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  cloak = new BufferGeometry();
  cloak.setAttribute('position', new BufferAttribute(place, 3));
  cloak.setAttribute('aAcross', new BufferAttribute(across, 3));
  cloak.setAttribute('aAlong', new BufferAttribute(along, 3));
  cloak.setAttribute('uv', new BufferAttribute(uv, 2));
  cloak.setIndex(index);
  cloak.computeBoundingSphere();
  // Waves and rage make it larger than it is at rest.
  cloak.boundingSphere!.radius *= 1.4;
  return cloak;
};
