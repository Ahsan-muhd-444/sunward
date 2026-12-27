import { chamfer, type Kit, type Ring, type V3 } from '../../kit';
import { P } from '../paints';
import { along, banded, edged, GAP, PI, plate, TAU, turned } from './shared';

/**
 * LOOM. A weaving loom as wide as the arena: a beam of armour plates between two tall horns, a yoke above it,
 * and threads of light between both. The front is +z. Sizes are those of the rules, before BOSS_SIZE.
 */

/** Half the length of the beam. */
export const BEAM = 16.4;
/** The middle line of the beam. Its ends come a little closer to the player. */
export const beamAt = (x: number): V3 => {
  const k = (x / BEAM) ** 2;
  return [x, 2.7 - 0.35 * k, -0.9 + 1.9 * k];
};
/** The middle line of the yoke, where the threads begin. */
export const yokeAt = (x: number): V3 => {
  const k = (x / BEAM) ** 2;
  return [x, 4.2 + 1.0 * k, -2.3 + 1.4 * k];
};
/** Where spindles hang, from left to right. */
export const HOOKS = [-14.4, -10.2, -6, 6, 10.2, 14.4] as const;

export const loomBeam = (k: Kit): void => {
  k.both((s) => {
    // Armour along the beam: two red plates, then a pale one, with fire in the gaps.
    const n = 9;
    const from = 3.1;
    const step = (BEAM - from) / n;
    for (let i = 0; i < n; i++) {
      const x = from + i * step;
      const h = 0.98 - i * 0.052;
      const d = 0.9 - i * 0.045;
      const pale = i % 3 === 2;
      along(k, beamAt(s * x), beamAt(s * (x + step - 0.17)), (len) => {
        k.loft(
          [
            chamfer(0, 0, d * 0.82, h * 0.82, h * 0.72, 0.4),
            chamfer(len * 0.22, 0, d, h, h * 0.86, 0.4),
            chamfer(len * 0.78, 0, d, h, h * 0.86, 0.4),
            chamfer(len, 0, d * 0.82, h * 0.82, h * 0.72, 0.4),
          ],
          plate(pale ? P.chalk : P.scarlet, pale ? P.chalk : P.scarlet),
        );
        k.slab(d * 0.9, 0.16, len * 0.5, pale ? P.scarlet : P.chalk, [0, h + 0.05, len * 0.5]);
      });
      // A tooth of the comb on every plate
      const top = yokeAt(s * (x + step * 0.42));
      const foot = beamAt(s * (x + step * 0.42));
      k.sweep(
        [
          [foot[0], foot[1] + h * 0.8, foot[2]],
          [foot[0], foot[1] + h * 0.8 + 0.75, foot[2] - 0.35],
          [foot[0] + s * 0.05, foot[1] + (top[1] - foot[1]) * 0.8, foot[2] + (top[2] - foot[2]) * 0.72],
        ],
        (t) => 0.2 * (1 - t) + 0.02,
        (t) => 0.13 * (1 - t) + 0.02,
        pale ? P.scarlet : P.chalk,
        { up: [0, 0, 1] },
      );
    }
    k.sweep(
      Array.from({ length: 14 }, (_, i) => beamAt(s * (2.2 + (i / 13) * (BEAM - 2.4)))),
      () => 0.5,
      () => 0.5,
      P.ember,
      { shape: 'tube' },
    );

    // The horns at both ends
    banded(
      k,
      [
        [s * (BEAM - 1.6), -4.4, 2.6],
        [s * (BEAM + 0.7), -2.6, 2.1],
        [s * (BEAM + 1.7), 0.4, 1.3],
        [s * (BEAM + 1.2), 3.6, 0.2],
        [s * (BEAM - 1.1), 6.0, -0.8],
        [s * (BEAM - 4.4), 7.1, -1.4],
      ],
      (t) => 1.02 * Math.sin((0.04 + t * 0.92) * PI) ** 0.75 + 0.03,
      (t) => 0.62 * Math.sin((0.04 + t * 0.92) * PI) ** 0.75 + 0.03,
      [P.scarlet, P.scarlet, P.chalk],
      { n: 9, up: [0, 0, 1], gap: 0.13 },
    );
    // Thorns on the outer side of the horn
    for (const [x, y, z, turn] of [
      [1.35, -2.1, 2.05, 0.75],
      [2.55, 0.3, 1.3, 0.12],
      [2.35, 2.9, 0.45, -0.3],
      [0.95, 5.3, -0.45, -0.75],
    ] as const)
      k.group([s * (BEAM + x), y, z], [0, 0, s * (turn - PI / 2)], () =>
        k.cone(0.34, 1.35, P.chalk, [0, 0.2, 0], [PI / 2, 0, 0], 6),
      );
    // Fist that holds beam and horn together
    k.ball(1.25, P.scarlet, [s * (BEAM + 0.5), 2.3, 1.0], [0.9, 0.95, 0.9], undefined, 18);
    k.hoop(0.72, 0.17, P.chalk, [s * (BEAM + 0.5), 2.35, 2.0], [PI / 2, 0, 0], 28);
    k.ball(0.55, P.core, [s * (BEAM + 0.5), 2.35, 1.95], [1, 1, 0.5]);

    // The yoke
    banded(
      k,
      Array.from({ length: 7 }, (_, i) => yokeAt(s * (0.9 + (i / 6) * (BEAM - 1.4)))),
      (t) => 0.42 - t * 0.12,
      (t) => 0.4 - t * 0.12,
      [plate(P.chalk, P.scarlet), plate(P.scarlet, P.scarlet), plate(P.scarlet, P.scarlet)],
      { n: 9, gap: 0.1 },
    );
  });

  // Hooks for the spindles
  for (const x of HOOKS) {
    const [, y, z] = beamAt(x);
    k.sweep(
      [
        [x, y + 0.7, z + 0.55],
        [x, y + 0.55, z + 1.5],
        [x, 2.5, 1.75],
        [x, 1.7, 1.6],
      ],
      (t) => 0.42 - t * 0.16,
      (t) => 0.3 - t * 0.08,
      edged(P.chalk, P.scarlet),
      { up: [1, 0, 0] },
    );
    turned(
      k,
      [
        [0.05, 0.2],
        [0.42, 0.16],
        [0.56, -0.08],
        [0.4, -0.12],
        [0.05, 0.02],
      ],
      P.iron,
      { sides: 16, crease: 0.6, at: [x, 1.72, 1.6] },
    );
  }

  // The wheel behind the core
  k.hoop(3.55, 0.36, plate(P.scarlet, P.scarlet), [0, 0, -0.9], [PI / 2, 0, 0], 56, TAU, 8);
  k.hoop(3.05, 0.1, P.ember, [0, 0, -0.75], [PI / 2, 0, 0], 48, TAU, 6);
  k.tube(3.1, 3.1, 0.3, GAP, [0, 0, -1.25], [0, 0, 0], 40);
  for (let i = 0; i < 16; i++) {
    k.group([0, 0, -0.9], [0, 0, (i / 16) * TAU], () => {
      const long = i % 2 === 0;
      k.group([0, long ? 4.15 : 3.98, 0], [PI / 2, 0, 0], () =>
        k.cone(long ? 0.42 : 0.26, long ? 1.25 : 0.6, P.chalk, [0, 0, 0], [0, 0, 0], 6),
      );
    });
  }
  k.both((s) =>
    k.sweep(
      [
        [s * 3.3, 0.9, -0.9],
        [s * 4.1, 2.0, -0.9],
        [s * 5.2, 2.7, -0.9],
      ],
      () => 0.34,
      () => 0.34,
      P.iron,
      { shape: 'tube' },
    ),
  );
  // The new moon above it: that is what all this work is for.
  k.crescent({ r: 1.4, width: 0.46, thick: 0.3, arc: 4.1, at: [0, 5.0, -2.1], rot: [PI / 2, 0, 0] }, P.chalk);
  k.ball(0.6, P.core, [0, 5.0, -2.1], [1, 1, 0.6]);
};

/** Half of the shuttle that hides the core, the right one. It is hollow: three plates that lie over each other. */
export const loomShuttle = (k: Kit): void => {
  const END = 4.3;
  const shape = (x: number): number => Math.max(0, 1 - (x / END) ** 1.7) ** 0.62;
  const shell = (x0: number, x1: number, r: number, paint: typeof P.chalk | typeof P.scarlet): void => {
    const rings: Ring[] = [];
    const cols = 16;
    for (let i = 0; i <= 6; i++) {
      const x = x0 + ((x1 - x0) * i) / 6;
      const ring: Ring = [];
      for (const [scale, dir] of [
        [r, 1],
        [r - 0.2, -1],
      ] as const) {
        for (let j = 0; j <= cols; j++) {
          const a = ((dir > 0 ? j / cols : 1 - j / cols) - 0.5) * 3.7;
          ring.push([x, Math.sin(a) * scale * shape(x), Math.cos(a) * scale * 0.94 * shape(x)]);
        }
      }
      rings.push(ring);
    }
    k.loft(rings, paint, { crease: 0.7 });
  };
  shell(0.05, 1.5, 2.95, P.chalk);
  shell(1.36, 2.9, 2.86, P.scarlet);
  shell(2.76, END - 0.02, 2.78, P.chalk);
  // Ribs and a seam that burns
  for (const [x, w, paint] of [
    [0.32, 0.14, P.scarlet],
    [1.46, 0.09, GAP],
    [2.84, 0.08, GAP],
  ] as const)
    k.crescent(
      { r: 2.98 * shape(x), width: w, thick: 0.09, arc: 3.6, at: [x, 0, 0], rot: [0, 0, PI / 2], stretch: 0.95 },
      paint,
    );
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.42;
    k.group([0.1, Math.sin(a) * 2.98, Math.cos(a) * 2.8], [-a, 0, 0], () =>
      k.slab(0.3, 0.3, 0.42, P.scarlet, [0.1, 0, 0]),
    );
  }
  k.cone(0.26, 1.5, P.scarlet, [END + 0.35, 0, 0], [0, -PI / 2, 0], 8);
};

/** Hangs with its axis upright and turns around it. */
export const loomSpindle = (k: Kit): void => {
  // Thread of light, wound around the bobbin
  turned(
    k,
    [
      [0.3, -0.72],
      [0.62, -0.68],
      [0.74, -0.5],
      [0.66, -0.4],
      [0.84, -0.2],
      [0.74, -0.08],
      [0.88, 0.08],
      [0.74, 0.2],
      [0.82, 0.34],
      [0.66, 0.46],
      [0.7, 0.6],
      [0.3, 0.7],
    ],
    P.core,
    { sides: 24 },
  );
  for (const [r, y] of [
    [0.76, -0.4],
    [0.86, -0.08],
    [0.84, 0.2],
    [0.76, 0.46],
  ] as const)
    k.hoop(r, 0.035, P.ember, [0, y, 0], [0, 0, 0], 28, TAU, 5);
  // Flanges
  turned(
    k,
    [
      [0.1, 1.12],
      [0.55, 1.05],
      [1.22, 0.86],
      [1.28, 0.74],
      [1.1, 0.68],
      [0.3, 0.66],
    ],
    (_x, _y, _z, _nx, ny) => (ny > 0.3 ? P.scarlet : P.chalk),
    { crease: 0.3 },
  );
  turned(
    k,
    [
      [0.3, -0.68],
      [1.02, -0.7],
      [1.18, -0.78],
      [1.1, -0.9],
      [0.5, -1.2],
      [0.24, -1.45],
      [0.02, -2.35],
    ],
    (_x, y) => (y < -1.42 ? P.chalk : P.scarlet),
    { crease: 0.3 },
  );
  k.tube(0.2, 0.2, 0.9, P.iron, [0, 1.42, 0], [PI / 2, 0, 0], 12);
  k.hoop(0.3, 0.08, P.chalk, [0, 1.28, 0], [0, 0, 0], 20);
  // Three blades that whirl around the bobbin
  for (let i = 0; i < 3; i++) {
    k.group([0, 0, 0], [0, (i / 3) * TAU, 0], () => {
      k.sweep(
        Array.from({ length: 11 }, (_, j): V3 => {
          const t = j / 10;
          const a = (t - 0.5) * 2.5;
          return [(t - 0.5) * 1.1, Math.sin(a) * 1.42, Math.cos(a) * 1.44];
        }),
        (t) => 0.3 * Math.sin((0.12 + t * 0.76) * PI) + 0.02,
        () => 0.09,
        (_x, y) => (Math.abs(y) > 0.95 ? P.chalk : P.scarlet),
        { up: [0, 0, 1] },
      );
    });
  }
};
