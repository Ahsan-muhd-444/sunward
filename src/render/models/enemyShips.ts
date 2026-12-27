import type { BufferGeometry } from 'three';
import type { EnemyId } from '@/sim/types';
import { chamfer, foil, Kit, oval, type Coat, type Paint, type PaintLike, type Ring, type V3 } from '../kit';
import { P } from './paints';

/**
 * The fleet of the Shroud. All of them follow one idea: crescents around a burning core,
 * like a small eclipse. Noses point to -z.
 */

/** Wings: one paint on top, another on the sharp edges, iron below. */
export const blade: PaintLike = (_x, _y, _z, _nx, ny) => (ny > 0.72 ? P.shell : ny > 0.05 ? P.shellEdge : P.iron);
/** Bodies. */
export const plating: PaintLike = (_x, _y, _z, _nx, ny) => (ny > 0.05 ? P.hide : P.iron);

/** Paints for the wings, their edges and the body. */
export const coat = (wing: Paint, edge: Paint, body: Paint): Coat =>
  new Map<Paint, Paint>([
    [P.shell, wing],
    [P.shellEdge, edge],
    [P.hide, body],
  ]);

/** Every kind wears the warning colours in its own way, so one learns to tell them apart. */
const COATS: Record<EnemyId, Coat> = {
  mite: coat(P.scarlet, P.chalk, P.chalk),
  dart: coat(P.scarlet, P.chalk, P.chalk),
  hornet: coat(P.scarlet, P.chalk, P.vermilion),
  weaver: coat(P.chalk, P.scarlet, P.scarlet),
  sower: coat(P.vermilion, P.chalk, P.scarlet),
  needle: coat(P.chalk, P.scarlet, P.scarlet),
  bulwark: coat(P.chalk, P.scarlet, P.scarlet),
  brood: coat(P.chalk, P.scarlet, P.scarlet),
  hound: coat(P.vermilion, P.chalk, P.chalk),
  lash: coat(P.scarlet, P.chalk, P.scarlet),
  prism: coat(P.chalk, P.vermilion, P.scarlet),
  hydra: coat(P.scarlet, P.chalk, P.vermilion),
  pod: coat(P.scarlet, P.chalk, P.scarlet),
  mine: coat(P.chalk, P.chalk, P.scarlet),
};

const shift = (rings: Ring[], dx: number, dy = 0, dz = 0): Ring[] =>
  rings.map((r) => r.map(([x, y, z]): V3 => [x + dx, y + dy, z + dz]));

/** A round eye: burning lens in a copper ring. */
export const eye = (k: Kit, r: number, at: V3, rot: V3 = [0, 0, 0]): void => {
  k.group(at, rot, () => {
    k.ball(r, P.core, [0, 0, 0.02 * r], [1, 1, 0.55]);
    k.hoop(r * 1.08, r * 0.2, P.shellEdge, [0, 0, 0], [Math.PI / 2, 0, 0], 24);
    k.hoop(r * 1.34, r * 0.14, P.iron, [0, 0, r * 0.12], [Math.PI / 2, 0, 0], 24);
  });
};

const thruster = (k: Kit, x: number, y: number, z: number, r: number): void => {
  k.lathe(
    [
      [r * 1.1, -0.3],
      [r * 1.2, -0.05],
      [r * 0.95, 0.16],
      [r * 0.8, 0.15],
    ],
    P.bone2,
    [x, y, z],
    [0, 0, 0],
    16,
  );
  k.lathe(
    [
      [r * 0.8, 0.15],
      [r * 0.6, 0.06],
      [0, 0.05],
    ],
    P.ember,
    [x, y, z],
    [0, 0, 0],
    16,
  );
};

const mite = (k: Kit): void => {
  k.crescent({ r: 0.86, width: 0.25, thick: 0.11, arc: 3.9, lift: 0.2, at: [0, -0.02, -0.08], stretch: 0.92 }, blade);
  k.crescent({ r: 0.6, width: 0.055, thick: 0.05, arc: 3.2, lift: 0.14, at: [0, 0.03, -0.08], stretch: 0.92 }, P.ember);
  k.loft(
    [
      oval(-0.42, 0.02, 0.05, 0.04, 0.04),
      oval(-0.2, 0.04, 0.22, 0.17, 0.12),
      oval(0.12, 0.08, 0.3, 0.26, 0.15),
      oval(0.55, 0.06, 0.2, 0.17, 0.11),
      oval(0.86, 0.03, 0.03, 0.03, 0.03),
    ],
    plating,
  );
  eye(k, 0.13, [0, 0.12, -0.36], [0.35, 0, 0]);
  k.both((s) =>
    k.sweep(
      [
        [s * 0.2, 0.2, 0.05],
        [s * 0.3, 0.3, 0.35],
        [s * 0.34, 0.34, 0.7],
      ],
      (t) => 0.07 * (1 - t),
      (t) => 0.03 * (1 - t),
      P.shellEdge,
    ),
  );
  thruster(k, 0, 0.05, 0.78, 0.1);
};

const dart = (k: Kit): void => {
  k.loft(
    [
      chamfer(-1.75, 0, 0.015, 0.015, 0.015),
      chamfer(-1.1, 0.01, 0.12, 0.08, 0.06),
      chamfer(-0.3, 0.03, 0.24, 0.17, 0.12),
      chamfer(0.4, 0.05, 0.27, 0.2, 0.14),
      chamfer(0.95, 0.04, 0.16, 0.12, 0.1),
    ],
    plating,
  );
  // Burning seam along the back
  k.sweep(
    [
      [0, 0.075, -1.2],
      [0, 0.17, -0.5],
      [0, 0.235, 0.1],
      [0, 0.245, 0.7],
    ],
    (t) => 0.035 + 0.02 * Math.sin(t * 3.1),
    () => 0.02,
    P.ember,
  );
  k.both((s) => {
    k.loft(
      [
        foil(s * 0.16, 0.02, -0.75, 0.85, 0.09),
        foil(s * 0.5, 0.0, -0.1, 0.98, 0.06),
        foil(s * 1.0, -0.08, 0.78, 1.34, 0.02),
      ],
      blade,
    );
    k.sweep(
      [
        [s * 0.24, 0.08, -0.62],
        [s * 0.6, 0.05, 0.08],
        [s * 1.02, -0.05, 0.86],
      ],
      (t) => 0.02 * (1 - t * 0.6),
      () => 0.015,
      P.emberSoft,
    );
    k.loft([foil(s * 0.1, 0.12, 0.2, 0.98, 0.05), foil(s * 0.36, 0.5, 0.72, 1.24, 0.012)], P.shell);
    thruster(k, s * 0.14, 0.05, 0.95, 0.09);
  });
  k.both((s) => k.box(0.04, 0.03, 0.2, P.crimson, [s * 0.13, 0.085, -0.92], [0.12, s * 0.17, 0]));
};

const hornet = (k: Kit): void => {
  k.loft(
    [
      chamfer(-1.05, -0.02, 0.1, 0.07, 0.08),
      chamfer(-0.75, 0.02, 0.32, 0.2, 0.17),
      chamfer(-0.1, 0.06, 0.46, 0.33, 0.24),
      chamfer(0.65, 0.07, 0.4, 0.3, 0.23),
      chamfer(1.2, 0.05, 0.22, 0.18, 0.15),
    ],
    plating,
  );
  eye(k, 0.19, [0, 0.13, -0.86], [0.55, 0, 0]);
  k.both((s) => {
    // Pincer wings that reach forward
    k.sweep(
      [
        [s * 0.3, 0.08, 0.35],
        [s * 0.85, 0.16, 0.42],
        [s * 1.35, 0.16, 0.12],
        [s * 1.6, 0.08, -0.45],
        [s * 1.5, -0.02, -1.05],
        [s * 1.18, -0.1, -1.5],
      ],
      (t) => 0.34 * Math.sin(Math.min(1, 0.32 + t * 0.72) * Math.PI) ** 0.8 + 0.01,
      (t) => 0.13 * (1 - t) + 0.02,
      blade,
      { crease: 0.4 },
    );
    k.sweep(
      [
        [s * 0.55, 0.24, 0.32],
        [s * 0.95, 0.27, 0.28],
        [s * 1.28, 0.24, 0.02],
        [s * 1.42, 0.15, -0.45],
        [s * 1.36, 0.05, -0.95],
      ],
      (t) => 0.045 * (1 - t * 0.5),
      () => 0.03,
      P.ember,
    );
    // Guns
    k.tube(0.05, 0.065, 0.95, P.bone2, [s * 0.5, -0.1, -0.72], [0, 0, 0], 8);
    k.tube(0.075, 0.075, 0.12, P.shellEdge, [s * 0.5, -0.1, -1.15], [0, 0, 0], 8);
    k.tube(0.035, 0.035, 0.02, P.ember, [s * 0.5, -0.1, -1.22], [0, 0, 0], 8);
    // Tail blades
    k.loft([foil(s * 0.2, 0.18, 0.35, 1.25, 0.06), foil(s * 0.52, 0.72, 0.95, 1.62, 0.012)], blade);
    thruster(k, s * 0.2, 0.06, 1.18, 0.14);
  });
  for (let i = 0; i < 3; i++) k.slab(0.42 - i * 0.05, 0.05, 0.16, P.shellEdge, [0, 0.38 - i * 0.012, -0.02 + i * 0.27]);
};

const weaver = (k: Kit): void => {
  k.lathe(
    [
      [0.02, 0.34],
      [0.3, 0.3],
      [0.52, 0.12],
      [0.56, 0],
      [0.5, -0.12],
      [0.3, -0.24],
      [0.02, -0.28],
    ],
    plating,
    [0, 0, 0],
    [-Math.PI / 2, 0, 0],
    24,
  );
  k.ball(0.27, P.core, [0, 0.22, 0], [1, 0.75, 1]);
  k.hoop(0.34, 0.06, P.shellEdge, [0, 0.26, 0], [0, 0, 0], 28);
  k.hoop(0.78, 0.035, P.ember, [0, 0.02, 0], [0, 0, 0], 40);
  for (let i = 0; i < 3; i++) {
    k.group([0, 0, 0], [0, (i / 3) * Math.PI * 2, 0], () => {
      k.sweep(
        Array.from({ length: 12 }, (_, j): V3 => {
          const t = j / 11;
          const a = t * 1.7;
          const r = 0.45 + t * 1.15;
          return [Math.sin(a) * r, 0.02 + 0.1 * Math.sin(t * Math.PI), Math.cos(a) * r];
        }),
        (t) => 0.3 * Math.sin((0.18 + t * 0.82) * Math.PI) ** 0.9 + 0.008,
        (t) => 0.11 * (1 - t) + 0.012,
        blade,
      );
      k.sweep(
        Array.from({ length: 8 }, (_, j): V3 => {
          const t = j / 7;
          const a = 0.3 + t * 1.15;
          const r = 0.68 + t * 0.78;
          return [Math.sin(a) * r, 0.15 - 0.03 * t, Math.cos(a) * r];
        }),
        (t) => 0.035 * (1 - t * 0.7),
        () => 0.02,
        P.ember,
      );
    });
  }
};

const sower = (k: Kit): void => {
  k.loft(
    [
      chamfer(-1.1, 0.04, 0.3, 0.1, 0.1, 0.5),
      chamfer(-0.7, 0.08, 0.72, 0.26, 0.2, 0.5),
      chamfer(0.1, 0.1, 0.86, 0.36, 0.26, 0.5),
      chamfer(0.85, 0.08, 0.66, 0.28, 0.22, 0.5),
      chamfer(1.3, 0.05, 0.36, 0.16, 0.14, 0.5),
    ],
    plating,
  );
  k.both((s) => {
    k.loft(
      [
        foil(s * 0.6, 0.08, -0.85, 0.95, 0.17),
        foil(s * 1.2, 0.14, -0.55, 0.82, 0.12),
        foil(s * 1.75, 0.34, -0.05, 0.75, 0.06),
        foil(s * 2.1, 0.7, 0.42, 0.85, 0.015),
      ],
      blade,
    );
    k.sweep(
      [
        [s * 0.75, 0.3, -0.45],
        [s * 1.25, 0.29, -0.2],
        [s * 1.75, 0.43, 0.18],
      ],
      (t) => 0.05 * (1 - t * 0.6),
      () => 0.02,
      P.ember,
    );
    eye(k, 0.12, [s * 0.32, 0.18, -0.94], [0.6, s * -0.25, 0]);
    thruster(k, s * 0.42, 0.06, 1.22, 0.16);
  });
  // The mines it carries, open on top
  for (let i = 0; i < 3; i++) {
    const z = -0.32 + i * 0.52;
    k.hoop(0.25, 0.05, P.shellEdge, [0, 0.44, z], [0, 0, 0], 20);
    k.ball(0.19, P.emberSoft, [0, 0.42, z], [1, 0.8, 1]);
    k.both((s) => k.slab(0.14, 0.12, 0.42, P.bone2, [s * 0.4, 0.44, z]));
  }
};

const needle = (k: Kit): void => {
  // Split rail gun
  k.both((s) => {
    k.loft(
      shift(
        [
          chamfer(-2.7, 0.02, 0.03, 0.05, 0.05),
          chamfer(-2.2, 0.02, 0.055, 0.1, 0.1),
          chamfer(-0.5, 0.04, 0.08, 0.15, 0.13),
          chamfer(0.2, 0.05, 0.1, 0.17, 0.15),
        ],
        s * 0.17,
      ),
      blade,
    );
    k.sweep(
      [
        [s * 0.09, 0.03, -2.5],
        [s * 0.09, 0.04, -0.6],
      ],
      () => 0.018,
      () => 0.05,
      P.ember,
    );
  });
  for (let i = 0; i < 4; i++)
    k.hoop(0.25 + i * 0.02, 0.035, i % 2 ? P.shellEdge : P.bone2, [0, 0.03, -1.95 + i * 0.42], [Math.PI / 2, 0, 0], 20);
  k.loft(
    [
      oval(-0.6, 0.06, 0.2, 0.16, 0.14),
      oval(-0.1, 0.09, 0.42, 0.34, 0.24, 2.6),
      oval(0.6, 0.1, 0.42, 0.34, 0.24, 2.6),
      oval(1.25, 0.06, 0.16, 0.14, 0.12),
    ],
    plating,
  );
  k.crescent({ r: 1.15, width: 0.3, thick: 0.12, arc: 2.9, lift: 0.3, at: [0, 0.04, -0.35], stretch: 0.9 }, blade);
  k.crescent({ r: 0.92, width: 0.04, thick: 0.03, arc: 2.3, lift: 0.22, at: [0, 0.14, -0.35], stretch: 0.9 }, P.ember);
  k.ball(0.2, P.core, [0, 0.38, 0.05], [1, 0.65, 1.3]);
  k.hoop(0.26, 0.05, P.shellEdge, [0, 0.36, 0.05], [0, 0, 0], 24);
  thruster(k, 0, 0.06, 1.2, 0.16);
};

const bulwark = (k: Kit): void => {
  k.loft(
    [
      chamfer(-0.7, 0.04, 0.5, 0.3, 0.3, 0.4),
      chamfer(-0.2, 0.08, 0.86, 0.5, 0.42, 0.4),
      chamfer(0.9, 0.1, 0.92, 0.52, 0.45, 0.4),
      chamfer(1.6, 0.08, 0.6, 0.34, 0.32, 0.4),
    ],
    plating,
  );
  // Three layers of armour in front, like a closed visor
  for (let i = 0; i < 3; i++) {
    k.crescent(
      {
        r: 1.75 - i * 0.2,
        width: 0.34 - i * 0.04,
        thick: 0.3 - i * 0.05,
        arc: 2.6 - i * 0.3,
        lift: -0.1,
        at: [0, 0.02 + i * 0.26, 0.62 - i * 0.05],
        rot: [0, Math.PI, 0],
        stretch: 1.05,
      },
      blade,
    );
  }
  k.crescent(
    { r: 1.52, width: 0.05, thick: 0.05, arc: 2.0, at: [0, 0.2, 0.42], rot: [0, Math.PI, 0], stretch: 1.12 },
    P.ember,
  );
  k.box(0.9, 0.06, 0.06, P.core, [0, 0.36, -0.68]);
  k.both((s) => {
    // Shoulder cannons
    k.tube(0.19, 0.22, 1.5, P.bone2, [s * 1.42, 0.16, -0.35], [0, 0, 0], 12);
    k.tube(0.25, 0.25, 0.22, P.shellEdge, [s * 1.42, 0.16, -1.05], [0, 0, 0], 12);
    k.tube(0.13, 0.13, 0.03, P.ember, [s * 1.42, 0.16, -1.17], [0, 0, 0], 12);
    k.slab(0.62, 0.2, 1.1, P.shell, [s * 1.3, 0.42, 0.42], [0, 0, s * -0.24]);
    k.box(0.05, 0.03, 0.62, P.emberSoft, [s * 1.3, 0.54, 0.42], [0, 0, s * -0.24]);
    k.loft([foil(s * 0.9, 0.2, 0.5, 1.75, 0.14), foil(s * 1.75, 0.55, 1.2, 2.1, 0.03)], blade);
    thruster(k, s * 0.42, 0.08, 1.6, 0.24);
  });
  k.greeble({ x: [-0.5, 0.5], z: [0, 1.2], y: 0.6 }, 16, [0.08, 0.2], P.bone2, 21);
};

const brood = (k: Kit): void => {
  k.loft(
    [
      chamfer(-2.6, 0, 0.5, 0.25, 0.25, 0.45),
      chamfer(-1.9, 0.05, 1.3, 0.55, 0.45, 0.45),
      chamfer(0, 0.1, 1.75, 0.8, 0.6, 0.45),
      chamfer(1.8, 0.1, 1.4, 0.66, 0.55, 0.45),
      chamfer(2.7, 0.05, 0.8, 0.4, 0.35, 0.45),
    ],
    plating,
  );
  // Ribs that wrap around a row of burning cells
  for (let i = 0; i < 5; i++) {
    const z = -1.45 + i * 0.72;
    k.crescent(
      {
        r: 1.62 - Math.abs(i - 2) * 0.16,
        width: 0.17,
        thick: 0.2,
        arc: 2.7,
        at: [0, -0.62, z],
        rot: [Math.PI / 2, 0, 0],
      },
      P.shell,
    );
    if (i < 4) k.ball(0.44 - Math.abs(i - 1.5) * 0.05, P.core, [0, 0.72, z + 0.36], [1.15, 0.5, 0.62]);
  }
  // Large outer crescents
  k.crescent({ r: 3.3, width: 0.72, thick: 0.3, arc: 3.5, lift: 0.4, at: [0, -0.05, -0.1], stretch: 0.92 }, blade);
  k.crescent({ r: 2.62, width: 0.09, thick: 0.07, arc: 2.9, lift: 0.3, at: [0, 0.22, -0.1], stretch: 0.92 }, P.ember);
  k.crescent({ r: 2.35, width: 0.34, thick: 0.2, arc: 2.6, lift: 0.5, at: [0, 0.42, 0.2], stretch: 0.95 }, blade);
  k.both((s) => {
    // Hangar mouths on both sides
    k.group([s * 2.35, 0.02, -0.1], [0, s * -0.12, 0], () => {
      k.loft(
        [
          chamfer(-1.2, 0, 0.3, 0.3, 0.26),
          chamfer(-0.95, 0, 0.52, 0.44, 0.36),
          chamfer(0.95, 0, 0.52, 0.44, 0.36),
          chamfer(1.25, 0, 0.3, 0.3, 0.26),
        ],
        P.bone2,
      );
      for (let i = 0; i < 4; i++) k.box(0.08, 0.5, 0.34, P.ember, [s * 0.5, 0, -0.72 + i * 0.48]);
      for (let i = 0; i < 5; i++) k.box(0.2, 0.7, 0.08, P.shellEdge, [s * 0.5, 0, -0.96 + i * 0.48]);
    });
    k.sweep(
      [
        [s * 0.9, 0.2, -2.2],
        [s * 1.3, 0.1, -2.9],
        [s * 1.0, -0.05, -3.6],
      ],
      (t) => 0.24 * (1 - t) + 0.01,
      (t) => 0.14 * (1 - t) + 0.01,
      blade,
    );
    thruster(k, s * 0.5, 0.1, 2.7, 0.32);
    k.loft([foil(s * 0.6, 0.6, 1.0, 2.7, 0.12), foil(s * 1.15, 1.5, 2.1, 3.3, 0.02)], blade);
    eye(k, 0.17, [s * 0.42, 0.24, -2.35], [0.6, s * -0.2, 0]);
  });
  k.greeble({ x: [-1.1, 1.1], z: [1.6, 2.4], y: 0.66 }, 18, [0.1, 0.26], P.bone2, 5);
};

const hound = (k: Kit): void => {
  // A long skull between two open jaws
  k.loft(
    [
      chamfer(-1.5, 0.02, 0.08, 0.06, 0.06),
      chamfer(-1.1, 0.06, 0.27, 0.18, 0.14),
      chamfer(-0.3, 0.1, 0.44, 0.34, 0.24),
      chamfer(0.6, 0.1, 0.52, 0.36, 0.26),
      chamfer(1.35, 0.05, 0.26, 0.2, 0.16),
    ],
    plating,
  );
  eye(k, 0.21, [0, 0.21, -0.94], [0.6, 0, 0]);
  k.both((s) => {
    k.sweep(
      [
        [s * 0.45, 0.0, 0.62],
        [s * 1.15, 0.02, 0.22],
        [s * 1.42, 0.02, -0.7],
        [s * 1.12, -0.02, -1.6],
        [s * 0.6, -0.06, -2.2],
      ],
      (t) => 0.34 * Math.sin(Math.min(1, 0.3 + t * 0.74) * Math.PI) ** 0.8 + 0.01,
      (t) => 0.15 * (1 - t) + 0.02,
      blade,
      { crease: 0.4 },
    );
    k.sweep(
      [
        [s * 0.8, 0.17, 0.3],
        [s * 1.14, 0.17, -0.15],
        [s * 1.2, 0.13, -0.8],
        [s * 0.95, 0.06, -1.55],
      ],
      (t) => 0.05 * (1 - t * 0.6),
      () => 0.03,
      P.ember,
    );
    // Teeth along the inside of the jaws
    for (let i = 0; i < 3; i++)
      k.cone(0.07, 0.34, P.shellEdge, [s * (0.96 - i * 0.13), 0, -0.95 - i * 0.36], [0, s * (1.15 - i * 0.2), 0], 6);
    // Ears, laid back
    k.loft(
      [
        foil(s * 0.3, 0.3, 0.05, 1.15, 0.09),
        foil(s * 0.95, 0.75, 0.85, 1.85, 0.04),
        foil(s * 1.4, 1.05, 1.65, 2.25, 0.01),
      ],
      blade,
    );
    // The tubes its shots come from
    k.group([s * 0.86, 0.32, 0.55], [0, s * -0.55, 0], () => {
      k.tube(0.17, 0.2, 0.95, P.bone2, [0, 0, 0], [0, 0, 0], 12);
      k.tube(0.21, 0.21, 0.12, P.shellEdge, [0, 0, -0.44], [0, 0, 0], 12);
      k.ball(0.13, P.crimson, [0, 0, -0.5]);
    });
    thruster(k, s * 0.28, 0.08, 1.36, 0.18);
  });
};

/** A burning eye in a ring of hooks. The beam can leave on every side, so it has no front. */
const lash = (k: Kit): void => {
  k.ball(0.5, P.core, [0, 0.04, 0], [1, 0.75, 1]);
  k.hoop(0.66, 0.12, P.shellEdge, [0, 0.04, 0], [0, 0, 0], 36);
  k.hoop(0.88, 0.1, P.iron, [0, 0.02, 0], [0, 0, 0], 36);
  k.hoop(1.06, 0.035, P.ember, [0, 0.04, 0], [0, 0, 0], 44);
  for (let i = 0; i < 4; i++)
    k.group([0, 0, 0], [0, (i / 4) * Math.PI * 2 + Math.PI / 4, 0], () => {
      k.slab(0.42, 0.2, 0.5, P.bone2, [0, 0.08, -0.92]);
      k.sweep(
        [
          [0.02, 0.04, -0.85],
          [0.26, 0.1, -1.25],
          [0.14, 0.06, -1.68],
          [-0.34, -0.02, -1.92],
        ],
        (t) => 0.27 * (1 - t) + 0.01,
        (t) => 0.15 * (1 - t) + 0.015,
        blade,
        { crease: 0.4 },
      );
      k.sweep(
        [
          [0.05, 0.21, -0.95],
          [0.22, 0.2, -1.3],
          [0.1, 0.13, -1.62],
        ],
        (t) => 0.04 * (1 - t * 0.6),
        () => 0.02,
        P.ember,
      );
    });
};

const prism = (k: Kit): void => {
  k.lathe(
    [
      [0.02, 0.5],
      [0.5, 0.42],
      [0.8, 0.16],
      [0.84, 0],
      [0.72, -0.2],
      [0.4, -0.36],
      [0.02, -0.4],
    ],
    plating,
    [0, 0, 0],
    [-Math.PI / 2, 0, 0],
    24,
  );
  k.ball(0.38, P.core, [0, 0.36, 0], [1, 0.7, 1]);
  k.hoop(0.48, 0.08, P.shellEdge, [0, 0.4, 0], [0, 0, 0], 28);
  for (let i = 0; i < 3; i++)
    k.group([0, 0, 0], [0, (i / 3) * Math.PI * 2, 0], () => {
      // Two rails with a lens at the end. This is where a beam comes out.
      k.both((s) =>
        k.loft(
          shift(
            [
              chamfer(-2.3, 0.02, 0.03, 0.06, 0.06),
              chamfer(-1.75, 0.04, 0.11, 0.18, 0.15),
              chamfer(-0.55, 0.06, 0.16, 0.26, 0.2),
            ],
            s * 0.29,
          ),
          blade,
        ),
      );
      k.box(0.16, 0.05, 1.1, P.emberSoft, [0, 0.05, -1.1]);
      k.ball(0.25, P.crimson, [0, 0.05, -1.78], [0.85, 0.85, 1.25], [0, 0, 0], 12);
      for (let j = 0; j < 2; j++) k.hoop(0.42, 0.05, P.shellEdge, [0, 0.05, -1.05 - j * 0.42], [Math.PI / 2, 0, 0], 20);
      // Shields between the arms
      k.crescent({ r: 1.5, width: 0.32, thick: 0.13, arc: 1.35, lift: 0.22, at: [0, 0, 0] }, blade);
      k.crescent({ r: 1.22, width: 0.045, thick: 0.03, arc: 1.05, lift: 0.18, at: [0, 0.1, 0] }, P.ember);
    });
};

const hydra = (k: Kit): void => {
  k.loft(
    [
      chamfer(-0.7, 0.1, 0.75, 0.34, 0.3, 0.4),
      chamfer(0.2, 0.14, 1.2, 0.56, 0.42, 0.4),
      chamfer(1.3, 0.12, 1.02, 0.5, 0.4, 0.4),
      chamfer(2.1, 0.06, 0.56, 0.3, 0.26, 0.4),
    ],
    plating,
  );
  for (let i = 0; i < 3; i++) k.ball(0.3 - i * 0.04, P.core, [0, 0.62 - i * 0.04, 0.05 + i * 0.62], [1.2, 0.55, 0.8]);
  k.crescent({ r: 2.35, width: 0.56, thick: 0.25, arc: 2.75, lift: 0.4, at: [0, -0.02, -0.25], stretch: 0.92 }, blade);
  k.crescent({ r: 1.84, width: 0.07, thick: 0.05, arc: 2.3, lift: 0.3, at: [0, 0.2, -0.25], stretch: 0.92 }, P.ember);
  for (const s of [-1, 0, 1]) {
    const tip = s === 0 ? -2.5 : -1.95;
    // Neck
    k.sweep(
      [
        [s * 0.5, 0.2, -0.3],
        [s * 0.95, 0.4, -0.85],
        [s * 1.36, 0.3, -1.4],
        [s * 1.36, 0.12, tip],
      ],
      (t) => 0.32 - t * 0.12,
      (t) => 0.27 - t * 0.1,
      P.iron,
      { shape: 'tube' },
    );
    for (let i = 0; i < 3; i++)
      k.hoop(
        0.33 - i * 0.03,
        0.055,
        i % 2 ? P.ember : P.shellEdge,
        [s * (0.8 + i * 0.24), 0.36 - i * 0.03, -0.75 - i * 0.36],
        [Math.PI / 2, 0, 0],
        12,
        undefined,
        5,
      );
    // Head
    k.group([s * 1.36, 0.12, tip], [0, s * -0.12, 0], () => {
      k.loft(
        [
          chamfer(-0.85, 0, 0.05, 0.05, 0.05),
          chamfer(-0.4, 0.03, 0.27, 0.19, 0.15),
          chamfer(0.25, 0.05, 0.34, 0.27, 0.2),
          chamfer(0.65, 0.03, 0.2, 0.15, 0.13),
        ],
        plating,
      );
      k.crescent({ r: 0.62, width: 0.2, thick: 0.1, arc: 3.6, lift: 0.1, at: [0, 0, -0.15] }, blade);
      k.ball(0.17, P.core, [0, 0.17, -0.42], [1, 0.55, 1], [0, 0, 0], 10);
      k.hoop(0.2, 0.04, P.shellEdge, [0, 0.17, -0.42], [-0.35, 0, 0], 14, undefined, 5);
    });
  }
  k.both((s) => {
    k.loft([foil(s * 0.7, 0.4, 0.7, 2.1, 0.12), foil(s * 1.35, 1.15, 1.6, 2.7, 0.02)], blade);
    thruster(k, s * 0.5, 0.08, 2.1, 0.27);
  });
  k.greeble({ x: [-0.7, 0.7], z: [1.35, 1.95], y: 0.5 }, 14, [0.08, 0.2], P.bone2, 9);
};

/** An egg in armour. The seams between its plates burn, and they get brighter until it opens. */
const pod = (k: Kit): void => {
  k.ball(1, P.ember, [0, 0.05, 0.05], [0.95, 0.8, 1.55], [0, 0, 0], 24);
  for (let i = 0; i < 6; i++)
    k.group([0, 0.05, 0.05], [0, 0, ((i + 0.5) / 6) * Math.PI * 2], () => {
      const paint = i % 2 === 0 ? P.shell : P.shellEdge;
      k.sweep(
        [
          [0, 0.24, -1.8],
          [0, 0.68, -1.16],
          [0, 0.95, -0.4],
          [0, 1, 0.3],
          [0, 0.78, 1.02],
          [0, 0.32, 1.6],
        ],
        (t) => 0.05 + 0.3 * Math.sin(Math.min(1, 0.08 + t * 0.88) * Math.PI) ** 0.7,
        () => 0.1,
        paint,
      );
      // The tips of the plates hold the egg shut.
      k.cone(0.15, 0.8, i % 2 === 0 ? P.shellEdge : P.shell, [0, 0.36, -1.86], [0.5, 0, 0], 6);
    });
  k.ball(0.3, P.core, [0, 0.1, -1.66], [1, 0.85, 1]);
  // Two arms carry it.
  k.both((s) =>
    k.sweep(
      [
        [s * 0.35, 0.1, 1.72],
        [s * 1.15, 0.1, 1.55],
        [s * 1.62, 0.08, 0.7],
        [s * 1.5, 0.05, -0.35],
        [s * 1.12, 0, -1.1],
      ],
      (t) => 0.2 * (1 - t) + 0.05,
      (t) => 0.12 * (1 - t) + 0.03,
      P.shellEdge,
      { crease: 0.4 },
    ),
  );
  thruster(k, 0, 0.05, 1.66, 0.28);
};

const mine = (k: Kit): void => {
  k.ball(0.5, plating, [0, 0, 0], 1, [0, 0, 0], 18);
  k.hoop(0.51, 0.055, P.ember, [0, 0, 0], [0, 0, 0], 32);
  k.hoop(0.5, 0.07, P.shellEdge, [0, 0, 0], [Math.PI / 2, 0, 0], 28);
  k.ball(0.17, P.core, [0, 0.44, 0], [1, 0.6, 1]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.group([0, 0, 0], [0, a, 0], () => {
      k.cone(0.11, 0.55, P.shell, [0, 0, -0.7], [0, 0, 0], 6);
      k.cone(0.09, 0.42, P.shellEdge, [0, 0.38, -0.42], [0.8, 0, 0], 6);
    });
  }
};

const BUILDERS: Record<EnemyId, (k: Kit) => void> = {
  mite,
  dart,
  hornet,
  weaver,
  sower,
  needle,
  bulwark,
  brood,
  hound,
  lash,
  prism,
  hydra,
  pod,
  mine,
};

export const ENEMY_ORDER = Object.keys(BUILDERS) as EnemyId[];

const cache = new Map<EnemyId, BufferGeometry>();
export const enemyGeometry = (id: EnemyId): BufferGeometry => {
  let g = cache.get(id);
  if (!g) {
    const k = new Kit(COATS[id]);
    BUILDERS[id](k);
    cache.set(id, (g = k.build()));
  }
  return g;
};
