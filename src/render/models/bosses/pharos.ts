import type { Kit, Ring, V3 } from '../../kit';
import { P } from '../paints';
import { banded, dim, GAP, PI, TAU, turned } from './shared';

/**
 * PHAROS. A lighthouse that stands in the deep. Its lamp is as high as the ship flies, the tower goes down below it,
 * and three lenses ride on a rail around it. Sizes are those of the rules, before BOSS_SIZE.
 */

/** Radius of the rail that the lenses ride on. */
export const RAIL = 5.8;
/** How far the tower leans away from the player. */
const LEAN = 0.36;

export const pharosTower = (k: Kit): void => {
  // Gallery under the lamp
  turned(
    k,
    [
      [2.2, -1.86],
      [3.3, -1.9],
      [3.55, -2.12],
      [3.35, -2.42],
      [2.3, -2.62],
      [1.6, -2.7],
    ],
    P.chalk,
    { sides: 40 },
  );
  for (let i = 0; i < 18; i++)
    k.group([0, 0, 0], [0, (i / 18) * TAU, 0], () => k.slab(0.5, 0.42, 0.24, P.scarlet, [0, -2.14, 3.5]));

  k.group([0, -2.5, 0], [LEAN, 0, 0], () => {
    const length = 6.6;
    const radius = (t: number): number => 1.72 + 1.35 * t ** 1.9;
    // Red and white rings like on any lighthouse. Below they get lost in the dark.
    const bands = 5;
    for (let i = 0; i < bands; i++) {
      const [t0, t1] = [i / bands, (i + 0.87) / bands];
      const paint = dim(i % 2 === 0 ? P.scarlet : P.chalk, [1, 1, 0.85, 0.6, 0.35][i]!);
      turned(
        k,
        [
          [radius(t0) - 0.3, -t0 * length],
          [radius(t0), -t0 * length - 0.02],
          [radius((t0 + t1) / 2) + 0.03, (-(t0 + t1) / 2) * length],
          [radius(t1), -t1 * length + 0.02],
          [radius(t1) - 0.3, -t1 * length],
        ],
        paint,
        { sides: 36, crease: 0.5 },
      );
      // Windows on the way down
      const a = -0.5 + i * 0.5;
      k.group([0, (-(t0 + t1) / 2) * length, 0], [0, a, 0], () => {
        k.box(0.36, 0.62, 0.12, GAP, [0, 0, radius((t0 + t1) / 2) + 0.03]);
        k.box(0.2, 0.44, 0.12, P.ember, [0, 0, radius((t0 + t1) / 2) + 0.07]);
      });
    }
    turned(
      k,
      [
        [1.4, 0],
        [1.5, -length * 0.4],
        [2.1, -length * 0.8],
        [2.7, -length],
        [0.1, -length - 0.4],
      ],
      P.ember,
      { crease: 0.6 },
    );
    // Brackets that carry the gallery
    for (let i = 0; i < 9; i++)
      k.group([0, 0, 0], [0, (i / 9) * TAU + 0.35, 0], () =>
        k.sweep(
          [
            [0, -1.25, 1.75],
            [0, -0.5, 2.15],
            [0, 0.12, 3.0],
          ],
          (t) => 0.16 + t * 0.06,
          () => 0.13,
          P.iron,
          { up: [1, 0, 0] },
        ),
      );
    // It holds on to the deep like an anchor
    for (let i = 0; i < 4; i++)
      k.group([0, 0, 0], [0, (i / 4) * TAU + PI / 4, 0], () =>
        banded(
          k,
          [
            [0, -3.4, 2.1],
            [0, -5.0, 3.2],
            [0, -5.9, 4.8],
            [0, -5.2, 6.2],
            [0, -3.7, 6.8],
          ],
          (t) => 0.62 * (1 - t) + 0.03,
          (t) => 0.5 * (1 - t) + 0.03,
          [dim(P.scarlet, 0.55), dim(P.scarlet, 0.7), dim(P.chalk, 0.8)],
          { n: 5, up: [1, 0, 0] },
        ),
      );
  });
};

/** The roof over the lamp, with the frown on its brim. It turns with the lamp and rises when that opens. */
export const pharosRoof = (k: Kit): void => {
  turned(
    k,
    [
      [0.3, 4.05],
      [0.75, 3.85],
      [1.7, 3.42],
      [2.6, 2.86],
      [3.2, 2.32],
      [3.45, 2.0],
      [3.3, 1.84],
      [2.6, 1.8],
      [0.4, 1.9],
    ],
    (_x, y, _z, _nx, ny) => (ny < -0.2 && y < 2 ? P.iron : P.scarlet),
    { sides: 40, crease: 0.35 },
  );
  // Ribs that grow into thorns, all around
  for (let i = 0; i < 9; i++)
    k.group([0, 0, 0], [0, (i / 9) * TAU + PI, 0], () => {
      k.sweep(
        [
          [0, 3.98, 0.7],
          [0, 3.2, 2.2],
          [0, 2.3, 3.4],
          [0, 1.85, 4.5],
          [0, 1.95, 5.5],
        ],
        (t) => (t < 0.6 ? 0.2 + t * 0.25 : 0.35 * (1 - (t - 0.6) / 0.4) + 0.01),
        (t) => 0.15 * (1 - t) + 0.02,
        P.chalk,
        { up: [0, 1, 0.4] },
      );
    });
  k.ball(0.55, P.vermilion, [0, 4.35, 0], 1, undefined, 16);
  k.cone(0.24, 1.3, P.chalk, [0, 5.25, 0], [PI / 2, 0, 0], 8);
  // It frowns
  k.both((s) =>
    k.sweep(
      [
        [s * 0.25, 1.05, 3.5],
        [s * 1.3, 1.45, 3.45],
        [s * 2.5, 2.05, 2.75],
        [s * 3.5, 2.9, 1.7],
      ],
      (t) => 0.42 * Math.sin((0.12 + t * 0.8) * PI) + 0.03,
      (t) => 0.3 * (1 - t * 0.6),
      P.chalk,
      { up: [0, 0.35, 1] },
    ),
  );
};

/** The lantern room under it. It turns, and it looks at +z. */
export const pharosHead = (k: Kit): void => {
  // Floor and posts. They reach into the roof, so that it has something to slide on.
  turned(
    k,
    [
      [0.4, -1.75],
      [2.75, -1.72],
      [2.85, -1.86],
      [0.4, -1.9],
    ],
    P.scarlet,
    { sides: 32, crease: 0.6 },
  );
  for (const a of [0.62, 1.25, 1.9, 2.52])
    k.both((s) => k.group([0, 0, 0], [0, a * s, 0], () => k.box(0.16, 4.3, 0.16, GAP, [0, 0.35, 2.72])));
  // Jaws: they show where it looks
  k.both((s) =>
    banded(
      k,
      [
        [s * 2.7, -1.2, 0.4],
        [s * 3.7, -1.35, 1.6],
        [s * 3.55, -1.5, 3.3],
        [s * 2.3, -1.55, 4.7],
      ],
      (t) => 0.62 * Math.sin((0.22 + t * 0.76) * PI) + 0.03,
      (t) => 0.4 * (1 - t) + 0.04,
      [P.scarlet, P.chalk, P.chalk],
      { n: 3, gap: 0.14 },
    ),
  );
};

/** The lower edge of the blinds, on the floor of the lantern room. */
export const SILL = -1.72;

/** The right half of the blinds around the lamp. They fold down to the floor, so the lamp is open on all sides. */
export const pharosBlind = (k: Kit): void => {
  const span = PI - 0.024;
  const rings: Ring[] = [];
  for (let i = 0; i <= 28; i++) {
    const a = 0.012 + (i / 28) * span;
    const at = (r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    rings.push([at(3.0, SILL), at(3.14, -0.9), at(3.2, 0), at(3.14, 0.9), at(3.0, 1.8), at(2.86, 1.8), at(2.86, SILL)]);
  }
  k.loft(rings, P.scarlet, { crease: 0.7 });
  // Hoops across it, like on a visor
  for (const [y, r] of [
    [-1.2, 3.12],
    [-0.4, 3.2],
    [0.4, 3.2],
    [1.2, 3.12],
  ] as const)
    k.hoop(r, 0.13, P.chalk, [0, y, 0], [0, span + 0.012 - PI / 2, 0], 36, span, 6);
};

/** The bolt that keeps the blinds shut. */
export const pharosBolt = (k: Kit): void => {
  k.tube(0.82, 0.92, 0.3, P.chalk, [0, 0, 0], [0, PI, 0], 24);
  k.hoop(0.6, 0.1, P.scarlet, [0, 0, 0.18], [PI / 2, 0, 0], 28);
  k.crescent({ r: 0.34, width: 0.13, thick: 0.08, arc: 4, at: [0, 0, 0.2], rot: [PI / 2, 0, 0] }, P.ember);
};

/** The rail around the tower with an arm for each lens. */
export const pharosRing = (k: Kit): void => {
  const y = -2.05;
  const n = 21;
  for (let i = 0; i < n; i++) {
    const arc = (TAU / n) * 0.88;
    k.hoop(RAIL, 0.24, i % 3 === 0 ? P.chalk : P.scarlet, [0, y, 0], [0, (i / n) * TAU, 0], 5, arc, 6);
  }
  k.hoop(RAIL, 0.13, P.ember, [0, y, 0], [0, 0, 0], 72, TAU, 6);
  for (let i = 0; i < 3; i++)
    k.group([0, 0, 0], [0, (i / 3) * TAU, 0], () => {
      banded(
        k,
        [
          [0, -2.7, 2.0],
          [0, -3.3, 3.6],
          [0, -2.9, 5.2],
          [0, -2.2, 5.9],
        ],
        (t) => 0.5 - t * 0.12,
        (t) => 0.34 - t * 0.06,
        [P.scarlet, P.chalk, P.scarlet],
        { n: 4 },
      );
      turned(
        k,
        [
          [0.1, -1.7],
          [0.9, -1.74],
          [1.05, -1.9],
          [0.8, -2.2],
          [0.1, -2.35],
        ],
        P.iron,
        { sides: 18, crease: 0.6, at: [0, 0, RAIL] },
      );
    });
};

/** A lens in its cage. It looks outwards (+z). */
export const pharosLens = (k: Kit): void => {
  // Glass in steps, the way lighthouses have it
  turned(
    k,
    [
      [0.2, -1.28],
      [0.98, -1.2],
      [1.18, -0.92],
      [1.02, -0.86],
      [1.32, -0.48],
      [1.14, -0.42],
      [1.42, 0],
      [1.14, 0.42],
      [1.32, 0.48],
      [1.02, 0.86],
      [1.18, 0.92],
      [0.98, 1.2],
      [0.2, 1.28],
    ],
    P.core,
    { crease: 0.3 },
  );
  for (const [r, y] of [
    [1.2, -0.89],
    [1.34, -0.45],
    [1.34, 0.45],
    [1.2, 0.89],
  ] as const)
    k.hoop(r, 0.045, P.ember, [0, y, 0], [0, 0, 0], 32, TAU, 5);
  // Cap and foot
  turned(
    k,
    [
      [0.04, 2.55],
      [0.22, 2.05],
      [0.95, 1.75],
      [1.62, 1.34],
      [1.7, 1.18],
      [1.45, 1.1],
      [0.3, 1.15],
    ],
    (_x, y) => (y > 2 ? P.chalk : P.scarlet),
    { crease: 0.35 },
  );
  turned(
    k,
    [
      [0.3, -1.15],
      [1.4, -1.1],
      [1.62, -1.24],
      [1.5, -1.5],
      [0.8, -1.8],
      [0.1, -1.85],
    ],
    P.chalk,
    { crease: 0.35 },
  );
  // Ribs all around, and a bright eye on the outer side
  for (let i = 0; i < 6; i++)
    k.group([0, 0, 0], [0, (i / 6) * TAU + PI / 6, 0], () =>
      k.sweep(
        [
          [0, 1.3, 1.5],
          [0, 0.7, 1.72],
          [0, 0, 1.82],
          [0, -0.7, 1.72],
          [0, -1.3, 1.45],
        ],
        () => 0.13,
        () => 0.1,
        i % 2 ? P.scarlet : P.chalk,
        { up: [0, 0, 1] },
      ),
    );
  // Horns on the cap
  k.both((s) =>
    k.sweep(
      [
        [s * 1.15, 1.45, 0],
        [s * 2.0, 1.75, 0],
        [s * 2.25, 2.5, 0],
        [s * 1.95, 3.2, 0],
      ],
      (t) => 0.27 * (1 - t) + 0.02,
      (t) => 0.27 * (1 - t) + 0.02,
      P.chalk,
      { up: [0, 0, 1] },
    ),
  );
  k.hoop(0.62, 0.12, P.chalk, [0, 0, 1.5], [PI / 2, 0, 0], 28);
  k.ball(0.55, P.core, [0, 0, 1.4], [1, 1, 0.45], undefined, 16);
};
