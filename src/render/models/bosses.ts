import type { BufferGeometry } from 'three';
import type { BossId } from '@/sim/types';
import { chamfer, foil, Kit, oval, type Coat, type Ring, type V3 } from '../kit';
import { loomBeam, loomShuttle, loomSpindle } from './bosses/loom';
import {
  matriarchBody,
  matriarchClaw,
  matriarchFinger,
  matriarchHead,
  matriarchLeg,
  matriarchLink,
  matriarchRib,
  matriarchRibEnd,
  matriarchSac,
  matriarchTail,
} from './bosses/matriarch';
import { nyxCrown, nyxLidLow, nyxLidTop, nyxLink, nyxSocket, nyxTip } from './bosses/nyx';
import { pharosBolt, pharosBlind, pharosHead, pharosLens, pharosRing, pharosRoof, pharosTower } from './bosses/pharos';
import { blade, coat, eye, plating } from './enemyShips';
import { P } from './paints';

/**
 * Bosses are made of several pieces, so that turrets turn, armour opens and segments swim.
 * The simulation decides where each piece is. The sizes here follow the hit circles in sim/bosses.
 */
const PI = Math.PI;
const TAU = PI * 2;

const vent = (k: Kit, x: number, y: number, z: number, r: number, rot: V3 = [0, 0, 0]): void => {
  k.group([x, y, z], rot, () => {
    k.lathe(
      [
        [r * 1.15, -0.5],
        [r * 1.25, -0.1],
        [r * 1.02, 0.22],
        [r * 0.86, 0.2],
      ],
      P.bone2,
      [0, 0, 0],
      [0, 0, 0],
      20,
    );
    k.lathe(
      [
        [r * 0.86, 0.2],
        [r * 0.6, 0.06],
        [0, 0.05],
      ],
      P.ember,
      [0, 0, 0],
      [0, 0, 0],
      20,
    );
  });
};

// ---------------------------------------------------------------- Harrow (faces +z)

const harrowHull = (k: Kit): void => {
  k.group([0, 0, 0], [0, PI, 0], () => {
    // Built with the nose to -z like everything else, then turned around.
    k.loft(
      [
        chamfer(-3.9, 0.05, 0.9, 0.35, 0.4, 0.45),
        chamfer(-2.8, 0.1, 1.9, 0.75, 0.75, 0.45),
        chamfer(-0.6, 0.2, 2.5, 1.15, 1, 0.45),
        chamfer(2.2, 0.25, 2.35, 1.2, 1, 0.45),
        chamfer(4.6, 0.2, 1.7, 0.95, 0.85, 0.45),
        chamfer(6.3, 0.1, 0.9, 0.5, 0.5, 0.45),
      ],
      plating,
    );
    // Spine: ribs with fire between them
    for (let i = 0; i < 6; i++) {
      const z = 0.2 + i * 0.95;
      k.crescent(
        { r: 1.75 - i * 0.12, width: 0.2, thick: 0.24, arc: 2.5, at: [0, -0.35, z], rot: [PI / 2, 0, 0] },
        P.shell,
      );
      if (i < 5) k.box(1.5 - i * 0.16, 0.12, 0.34, P.ember, [0, 1.36 - i * 0.05, z + 0.48]);
    }
    k.both((s) => {
      // Two crescent wings on each side carry the turret pods
      k.sweep(
        [
          [s * 1.4, 0.35, 2.4],
          [s * 3.4, 0.62, 2.1],
          [s * 5.4, 0.55, 0.9],
          [s * 7.0, 0.3, -0.9],
          [s * 7.7, 0.0, -3.0],
          [s * 7.1, -0.25, -4.9],
        ],
        (t) => 1.25 * Math.sin((0.3 + t * 0.7) * PI) ** 0.75 + 0.02,
        (t) => 0.5 * (1 - t) + 0.03,
        blade,
      );
      k.sweep(
        [
          [s * 1.9, 0.95, 2.0],
          [s * 3.5, 1.08, 1.75],
          [s * 5.2, 0.95, 0.65],
          [s * 6.5, 0.62, -0.85],
        ],
        (t) => 0.13 * (1 - t * 0.6),
        () => 0.08,
        P.ember,
      );
      k.sweep(
        [
          [s * 1.6, -0.3, 1.0],
          [s * 3.2, -0.5, 0.2],
          [s * 4.5, -0.6, -1.4],
          [s * 4.9, -0.6, -3.1],
        ],
        (t) => 0.72 * Math.sin((0.3 + t * 0.7) * PI) ** 0.8 + 0.02,
        (t) => 0.3 * (1 - t) + 0.02,
        blade,
      );
      // Jaw blades next to the core
      k.sweep(
        [
          [s * 1.5, 0.1, -1.6],
          [s * 2.05, 0.1, -3.2],
          [s * 1.7, 0.05, -4.8],
          [s * 0.95, 0, -6.0],
        ],
        (t) => 0.55 * (1 - t) + 0.02,
        (t) => 0.42 * (1 - t) + 0.02,
        blade,
      );
      k.loft([foil(s * 1.2, 0.9, 2.6, 5.8, 0.24), foil(s * 2.1, 2.7, 4.7, 6.9, 0.04)], blade);
      k.greeble({ x: s > 0 ? [1.3, 2.1] : [-2.1, -1.3], z: [-0.4, 3.6], y: 1.05 }, 22, [0.14, 0.4], P.bone2, 31);
      k.box(0.1, 0.1, 0.5, P.crimson, [s * 7.35, 0.42, -2.0]);
      vent(k, s * 0.85, 0.2, 6.1, 0.55);
      vent(k, s * 2.1, 0.15, 4.7, 0.38);
      eye(k, 0.2, [s * 1.35, 0.72, -2.65], [0.6, s * -0.35, 0]);
    });
    // Dark well around the core
    k.hoop(1.72, 0.3, P.shellEdge, [0, 0.62, -2.4], [0, 0, 0], 48);
    k.tube(1.6, 1.4, 0.8, P.black, [0, 0.35, -2.4], [PI / 2, 0, 0], 32, true);
  });
};

const harrowPod = (k: Kit): void => {
  k.lathe(
    [
      [0.05, 1.0],
      [0.8, 0.92],
      [1.35, 0.55],
      [1.55, 0],
      [1.3, -0.6],
      [0.6, -0.95],
    ],
    plating,
    [0, 0, 0],
    [-PI / 2, 0, 0],
    28,
  );
  k.hoop(1.56, 0.13, P.shellEdge, [0, 0.05, 0], [0, 0, 0], 40);
  k.hoop(1.2, 0.09, P.ember, [0, 0.74, 0], [0, 0, 0], 36);
  eye(k, 0.42, [0, 0.42, 1.38], [-0.5, PI, 0]);
  k.both((s) => {
    k.tube(0.24, 0.19, 2.3, P.bone2, [s * 0.72, 0.1, 1.85], [0, 0, 0], 12);
    k.tube(0.3, 0.3, 0.32, P.shellEdge, [s * 0.72, 0.1, 2.85], [0, 0, 0], 12);
    k.tube(0.16, 0.16, 0.04, P.ember, [s * 0.72, 0.1, 3.02], [0, 0, 0], 12);
    k.slab(0.55, 0.3, 1.2, P.shell, [s * 1.05, 0.75, -0.1], [0, 0, s * -0.4]);
  });
};

/** One of four plates that cover the core. Opens outwards. */
const harrowPetal = (k: Kit): void => {
  k.sweep(
    [
      [0, 1.5, 0.0],
      [0, 1.42, 0.7],
      [0, 1.0, 1.35],
      [0, 0.15, 1.85],
    ],
    (t) => 1.28 * Math.sin((0.06 + t * 0.52) * PI) + 0.06,
    (t) => 0.15 * (1 - t) + 0.05,
    blade,
  );
  k.sweep(
    [
      [0, 1.66, 0.25],
      [0, 1.52, 0.8],
      [0, 1.1, 1.35],
    ],
    () => 0.06,
    () => 0.05,
    P.emberSoft,
  );
};

// ---------------------------------------------------------------- Leviathan (nose to -z)

const leviathanHead = (k: Kit): void => {
  k.loft(
    [
      oval(-2.2, 0.5, 0.35, 0.22, 0.12, 2.6),
      oval(-1.4, 0.55, 1.0, 0.5, 0.2, 2.6),
      oval(-0.2, 0.5, 1.5, 0.85, 0.35, 2.6),
      oval(1.0, 0.35, 1.45, 0.9, 0.7, 2.6),
      oval(2.1, 0.2, 1.0, 0.7, 0.7, 2.4),
    ],
    plating,
  );
  k.both((s) => {
    // Horns that sweep back
    k.sweep(
      [
        [s * 0.9, 1.0, 0.0],
        [s * 1.7, 1.5, 0.9],
        [s * 2.2, 1.7, 2.3],
        [s * 2.1, 1.6, 3.8],
      ],
      (t) => 0.4 * (1 - t) + 0.02,
      (t) => 0.28 * (1 - t) + 0.02,
      blade,
    );
    k.sweep(
      [
        [s * 1.1, 0.4, 0.2],
        [s * 2.1, 0.45, 0.7],
        [s * 2.9, 0.35, 1.9],
      ],
      (t) => 0.5 * (1 - t) + 0.02,
      (t) => 0.16 * (1 - t) + 0.02,
      blade,
    );
    eye(k, 0.26, [s * 0.86, 0.86, -1.1], [0.55, s * -0.5, 0]);
    k.sweep(
      [
        [s * 0.5, 1.02, -1.0],
        [s * 0.72, 1.3, 0.0],
        [s * 0.7, 1.28, 1.2],
      ],
      (t) => 0.08 * (1 - t * 0.4),
      () => 0.05,
      P.ember,
    );
  });
  for (let i = 0; i < 4; i++)
    k.group([0, 1.2 - i * 0.06, -0.3 + i * 0.6], [-0.5, 0, 0], () =>
      k.cone(0.16, 0.8, P.shellEdge, [0, 0.12, 0.2], [2.2, 0, 0], 6),
    );
  // Fire inside the mouth
  k.ball(0.75, P.core, [0, 0.05, -0.55], [1.2, 0.5, 1.3]);
};

/** Half of the lower jaw. The other half is mirrored. */
const leviathanJaw = (k: Kit): void => {
  k.sweep(
    [
      [0.55, -0.15, 0.9],
      [1.35, -0.2, 0.0],
      [1.35, -0.22, -1.3],
      [0.7, -0.2, -2.5],
      [0.12, -0.15, -3.0],
    ],
    (t) => 0.5 * (1 - t) + 0.05,
    (t) => 0.3 * (1 - t) + 0.04,
    blade,
  );
  for (let i = 0; i < 4; i++)
    k.cone(0.1, 0.55, P.shellEdge, [1.05 - i * 0.24, 0.08, -0.75 - i * 0.5], [1.2, 0.5, 0], 6);
};

const leviathanSegment = (k: Kit, tail: boolean): void => {
  const s0 = tail ? 0.72 : 1;
  k.loft(
    [
      oval(-1.35 * s0, 0.05, 0.62 * s0, 0.5 * s0, 0.5 * s0, 2.5),
      oval(-0.7 * s0, 0.1, 1.12 * s0, 0.82 * s0, 0.7 * s0, 2.6),
      oval(0.4 * s0, 0.1, 1.2 * s0, 0.86 * s0, 0.72 * s0, 2.6),
      oval(1.35 * s0, 0.05, 0.7 * s0, 0.52 * s0, 0.5 * s0, 2.5),
    ],
    plating,
  );
  k.crescent(
    { r: 1.18 * s0, width: 0.3 * s0, thick: 0.2, arc: 3.4, at: [0, 0.0, -0.05], rot: [PI / 2, 0, 0] },
    P.shell,
  );
  k.crescent(
    { r: 1.08 * s0, width: 0.09, thick: 0.1, arc: 2.6, at: [0, 0.05, 0.42 * s0], rot: [PI / 2, 0, 0] },
    P.ember,
  );
  k.ball(0.32 * s0, P.core, [0, 0.86 * s0, -0.1], [1, 0.5, 1.25]);
  k.hoop(0.42 * s0, 0.07, P.shellEdge, [0, 0.86 * s0, -0.1], [0, 0, 0], 24);
  k.both((s) => {
    k.sweep(
      [
        [s * 0.95 * s0, 0.1, -0.2],
        [s * 1.7 * s0, 0.2, 0.2],
        [s * 2.1 * s0, 0.05, 1.2],
      ],
      (t) => 0.42 * s0 * (1 - t) + 0.02,
      (t) => 0.12 * (1 - t) + 0.015,
      blade,
    );
  });
  if (tail) {
    k.both((s) =>
      k.sweep(
        [
          [s * 0.2, 0.05, 0.7],
          [s * 0.9, 0.05, 1.7],
          [s * 0.75, 0, 3.4],
        ],
        (t) => 0.4 * Math.sin((0.2 + t * 0.8) * PI) + 0.02,
        () => 0.06,
        blade,
      ),
    );
  }
};

// ---------------------------------------------------------------- Anvil

const anvilCore = (k: Kit): void => {
  k.lathe(
    [
      [0.1, 1.9],
      [1.5, 1.75],
      [2.3, 1.2],
      [2.95, 0.5],
      [3.1, -0.1],
      [2.7, -0.9],
      [1.6, -1.6],
      [0.1, -1.8],
    ],
    plating,
    [0, 0, 0],
    [-PI / 2, 0, 0],
    8,
    0.2,
  );
  k.hoop(3.05, 0.24, P.shellEdge, [0, 0.1, 0], [0, 0, 0], 48);
  k.hoop(2.35, 0.1, P.ember, [0, 1.28, 0], [0, 0, 0], 48);
  k.ball(1.25, P.core, [0, 1.55, 0], [1, 0.55, 1]);
  k.hoop(1.5, 0.22, P.bone2, [0, 1.72, 0], [0, 0, 0], 36);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + PI / 8;
    k.group([0, 0, 0], [0, a, 0], () => {
      k.slab(0.85, 0.4, 1.0, P.bone2, [0, 0.92, 2.2], [0.75, 0, 0]);
      k.box(0.5, 0.1, 0.12, P.emberSoft, [0, 0.5, 2.92], [0.5, 0, 0]);
    });
  }
};

/** Cover plate of the core, a wedge that slides outwards. */
const anvilCover = (k: Kit): void => {
  k.loft(
    [
      [
        [-0.16, 1.75, 0.2],
        [0.16, 1.75, 0.2],
        [0.16, 2.15, 0.2],
        [-0.16, 2.15, 0.2],
      ],
      [
        [-0.82, 1.35, 1.95],
        [0.82, 1.35, 1.95],
        [0.7, 1.85, 1.95],
        [-0.7, 1.85, 1.95],
      ],
      [
        [-0.98, 0.85, 2.5],
        [0.98, 0.85, 2.5],
        [0.84, 1.2, 2.55],
        [-0.84, 1.2, 2.55],
      ],
    ],
    P.shell,
  );
  k.box(0.1, 0.06, 1.2, P.ember, [0, 2.06, 1.1], [0.2, 0, 0]);
};

const anvilRing = (k: Kit, radius: number): void => {
  k.hoop(radius, 0.42, plating, [0, 0, 0], [0, 0, 0], 72, TAU, 6);
  k.hoop(radius - 0.75, 0.16, P.bone2, [0, 0.3, 0], [0, 0, 0], 72);
  k.hoop(radius, 0.1, P.ember, [0, 0.46, 0], [0, 0, 0], 72);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    k.group([0, 0, 0], [0, a, 0], () => {
      k.slab(0.95, 0.34, 0.7, i % 3 ? P.shell : P.shellEdge, [0, 0.42, radius + 0.2]);
      if (i % 2) k.box(0.1, 0.1, 0.9, P.bone2, [0, 0.12, radius - 0.5]);
    });
  }
  for (let i = 0; i < 4; i++) {
    k.group([0, 0, 0], [0, (i / 4) * TAU + PI / 4, 0], () => {
      // Trusses to the hub
      k.both((s) =>
        k.sweep(
          [
            [s * 0.5, -0.2, 2.6],
            [s * 0.75, 0.1, radius - 0.6],
          ],
          () => 0.16,
          () => 0.16,
          P.bone2,
          { shape: 'tube' },
        ),
      );
      for (let j = 0; j < 5; j++)
        k.box(1.2, 0.12, 0.12, P.iron, [0, -0.1 + j * 0.03, 3.2 + j * 1.05], [0, j % 2 ? 0.6 : -0.6, 0]);
    });
  }
  // Empty mounts for the emitters
  for (let i = 0; i < 6; i++) {
    const a = i < 4 ? i * (PI / 2) : PI / 4 + (i - 4) * PI;
    k.group([0, 0, 0], [0, a, 0], () => {
      k.lathe(
        [
          [0.1, 0.45],
          [1.1, 0.4],
          [1.3, 0],
          [1.0, -0.6],
        ],
        P.iron,
        [0, 0, radius],
        [-PI / 2, 0, 0],
        20,
      );
      k.hoop(1.18, 0.1, P.shellEdge, [0, 0.35, radius], [0, 0, 0], 32);
    });
  }
};

/** Faces outwards (+z). */
const anvilEmitter = (k: Kit): void => {
  k.lathe(
    [
      [0.1, 1.15],
      [0.7, 1.05],
      [1.15, 0.6],
      [1.25, 0.2],
    ],
    plating,
    [0, 0.1, 0],
    [-PI / 2, 0, 0],
    8,
    0.2,
  );
  k.ball(0.5, P.core, [0, 1.15, 0], [1, 0.8, 1]);
  k.hoop(0.66, 0.11, P.shellEdge, [0, 1.12, 0], [0, 0, 0], 32);
  k.tube(0.42, 0.34, 1.1, P.bone2, [0, 0.5, 1.3], [0, 0, 0], 12);
  k.tube(0.46, 0.46, 0.2, P.shellEdge, [0, 0.5, 1.8], [0, 0, 0], 12);
  k.tube(0.28, 0.28, 0.05, P.ember, [0, 0.5, 1.92], [0, 0, 0], 12);
  k.both((s) =>
    k.sweep(
      [
        [s * 0.7, 0.5, -0.6],
        [s * 1.35, 0.9, 0.1],
        [s * 1.2, 0.8, 1.3],
      ],
      (t) => 0.34 * (1 - t) + 0.02,
      (t) => 0.14 * (1 - t) + 0.02,
      blade,
    ),
  );
};

// ---------------------------------------------------------------- The Twins (nose to -z). Two halves of one ring.

const twin = (k: Kit, side: 1 | -1): void => {
  const pale = side < 0;
  const skin = pale ? P.chalk : P.scarlet;
  const trim = pale ? P.scarlet : P.chalk;
  const light = pale ? { color: 0xffe0a0, glow: 5 } : P.ember;
  const shell = (_x: number, _y: number, _z: number, _nx: number, ny: number) =>
    ny > 0.55 ? skin : ny > 0 ? trim : P.iron;
  k.loft(
    [
      chamfer(-3.0, 0, 0.03, 0.03, 0.03),
      chamfer(-2.2, 0.02, 0.24, 0.17, 0.13),
      chamfer(-0.9, 0.08, 0.52, 0.4, 0.28),
      chamfer(0.6, 0.12, 0.58, 0.46, 0.34),
      chamfer(1.9, 0.08, 0.34, 0.28, 0.22),
    ],
    (_x, _y, z, _nx, ny) => (z < -2.2 ? trim : ny > 0.1 ? skin : P.iron),
  );
  // The half moon on the outer side
  k.sweep(
    Array.from({ length: 16 }, (_, i): V3 => {
      const a = (-0.52 + (i / 15) * 1.12) * PI;
      return [side * (0.35 + Math.cos(a) * 2.35), 0.1 + 0.14 * Math.sin(i * 0.2), Math.sin(a) * 2.5 + 0.1];
    }),
    (t) => 0.5 * Math.sin(t * PI) ** 0.8 + 0.012,
    (t) => 0.17 * Math.sin(t * PI) ** 0.7 + 0.01,
    shell,
  );
  k.sweep(
    Array.from({ length: 14 }, (_, i): V3 => {
      const a = (-0.4 + (i / 13) * 0.86) * PI;
      return [side * (0.35 + Math.cos(a) * 2.02), 0.28, Math.sin(a) * 2.15 + 0.1];
    }),
    (t) => 0.07 * Math.sin(t * PI) + 0.008,
    () => 0.035,
    light,
  );
  // Straight blade on the inner side
  k.loft(
    [
      foil(side * -0.4, 0.08, -1.0, 1.5, 0.13),
      foil(side * -1.1, 0.06, 0.1, 1.7, 0.08),
      foil(side * -1.65, -0.05, 1.05, 2.1, 0.02),
    ],
    shell,
  );
  k.both((s) => {
    k.loft([foil(s * 0.3, 0.38, 0.6, 2.0, 0.08), foil(s * 0.62, 1.15, 1.45, 2.5, 0.015)], shell);
    k.tube(0.08, 0.1, 1.6, P.bone2, [s * 0.44, -0.12, -1.4], [0, 0, 0], 10);
    k.tube(0.05, 0.05, 0.03, light, [s * 0.44, -0.12, -2.22], [0, 0, 0], 8);
    k.lathe(
      [
        [0.26, -0.3],
        [0.29, -0.05],
        [0.24, 0.2],
        [0.2, 0.19],
      ],
      P.bone2,
      [s * 0.24, 0.1, 1.9],
      [0, 0, 0],
      16,
    );
    k.lathe(
      [
        [0.2, 0.19],
        [0.14, 0.08],
        [0, 0.07],
      ],
      light,
      [s * 0.24, 0.1, 1.9],
      [0, 0, 0],
      16,
    );
  });
  k.ball(0.3, pale ? { color: 0xffedc4, glow: 7 } : P.core, [0, 0.46, -0.45], [0.8, 0.6, 1.7]);
  k.sweep(
    [
      [0, 0.55, 0.15],
      [0, 0.6, 0.9],
      [0, 0.42, 1.6],
    ],
    (t) => 0.06 * (1 - t * 0.5),
    () => 0.04,
    light,
  );
};

// ---------------------------------------------------------------- Eclipse

const eclipseCore = (k: Kit): void => {
  k.ball(2.15, P.core, [0, 0, 0], 1, [0, 0, 0], 40);
};

/** A quarter of the black sphere around the core. */
const eclipseShard = (k: Kit): void => {
  const rows = 14;
  const cols = 14;
  const rings: Ring[] = [];
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const phi = -PI / 2 + (0.03 + v * 0.94) * PI;
    const ring: Ring = [];
    const span = (TAU / 4) * 0.94;
    for (const [r, dir] of [
      [3.0, 1],
      [2.72, -1],
    ] as const) {
      for (let j = 0; j <= cols; j++) {
        const u = dir > 0 ? j / cols : 1 - j / cols;
        const a = (u - 0.5) * span;
        ring.push([Math.sin(a) * Math.cos(phi) * r, Math.sin(phi) * r, Math.cos(a) * Math.cos(phi) * r]);
      }
    }
    rings.push(ring);
  }
  k.loft(rings, P.shell, { crease: 0.6 });
  k.crescent({ r: 3.02, width: 0.05, thick: 0.05, arc: 2.2, at: [0, 0, 0], rot: [PI / 2, PI / 2, 0] }, P.ember);
};

const eclipseHalo = (k: Kit): void => {
  k.hoop(4.75, 0.2, plating, [0, 0, 0], [0, 0, 0], 96, TAU, 6);
  k.hoop(4.42, 0.06, P.ember, [0, 0.05, 0], [0, 0, 0], 96);
  for (let i = 0; i < 24; i++) {
    k.group([0, 0, 0], [0, (i / 24) * TAU, 0], () => {
      const long = i % 4 === 0;
      k.cone(
        long ? 0.2 : 0.11,
        long ? 1.9 : 0.8,
        long ? P.shellEdge : P.shell,
        [0, 0, 4.9 + (long ? 0.9 : 0.35)],
        [0, PI, 0],
        6,
      );
    });
  }
};

/** Shutter: a large crescent plate that shields the core. Faces outwards (+z). */
const eclipseShutter = (k: Kit): void => {
  k.crescent({ r: 3.6, width: 0.95, thick: 0.42, arc: 1.9, lift: -0.35, at: [0, 0.05, -3.25], stretch: 1 }, blade);
  k.crescent({ r: 3.25, width: 0.1, thick: 0.08, arc: 1.5, at: [0, 0.42, -3.2] }, P.ember);
  k.loft(
    [chamfer(-0.9, 0.1, 0.4, 0.3, 0.3), chamfer(0.1, 0.2, 0.75, 0.5, 0.4), chamfer(0.9, 0.15, 0.5, 0.35, 0.3)],
    P.bone2,
  );
  eye(k, 0.42, [0, 0.62, 0.15], [PI / 2 + 0.25, 0, 0]);
  k.cone(0.34, 1.6, P.shellEdge, [0, 0.1, 1.5], [0, PI, 0], 6);
  k.both((s) =>
    k.sweep(
      [
        [s * 0.4, 0.1, -0.8],
        [s * 0.7, 0, -1.8],
        [s * 0.35, -0.1, -2.9],
      ],
      () => 0.12,
      () => 0.12,
      P.bone2,
      { shape: 'tube' },
    ),
  );
};

export type BossPieceId =
  | 'harrowHull'
  | 'harrowPod'
  | 'harrowPetal'
  | 'leviathanHead'
  | 'leviathanJaw'
  | 'leviathanSegment'
  | 'leviathanTail'
  | 'anvilCore'
  | 'anvilCover'
  | 'anvilRing'
  | 'anvilEmitter'
  | 'twinAsh'
  | 'twinEmber'
  | 'eclipseCore'
  | 'eclipseShard'
  | 'eclipseHalo'
  | 'eclipseShutter'
  | 'loomBeam'
  | 'loomShuttle'
  | 'loomSpindle'
  | 'pharosTower'
  | 'pharosRoof'
  | 'pharosHead'
  | 'pharosBlind'
  | 'pharosBolt'
  | 'pharosRing'
  | 'pharosLens'
  | 'matriarchBody'
  | 'matriarchHead'
  | 'matriarchTail'
  | 'matriarchRib'
  | 'matriarchRibEnd'
  | 'matriarchLeg'
  | 'matriarchSac'
  | 'matriarchLink'
  | 'matriarchClaw'
  | 'matriarchFinger'
  | 'nyxCrown'
  | 'nyxSocket'
  | 'nyxLidTop'
  | 'nyxLidLow'
  | 'nyxLink'
  | 'nyxTip';

const BUILDERS: Record<BossPieceId, (k: Kit) => void> = {
  harrowHull,
  harrowPod,
  harrowPetal,
  leviathanHead,
  leviathanJaw,
  leviathanSegment: (k) => leviathanSegment(k, false),
  leviathanTail: (k) => leviathanSegment(k, true),
  anvilCore,
  anvilCover,
  anvilRing: (k) => anvilRing(k, 8.6),
  anvilEmitter,
  twinAsh: (k) => twin(k, -1),
  twinEmber: (k) => twin(k, 1),
  eclipseCore,
  eclipseShard,
  eclipseHalo,
  eclipseShutter,
  loomBeam,
  loomShuttle,
  loomSpindle,
  pharosTower,
  pharosRoof,
  pharosHead,
  pharosBlind,
  pharosBolt,
  pharosRing,
  pharosLens,
  matriarchBody,
  matriarchHead,
  matriarchTail,
  matriarchRib,
  matriarchRibEnd,
  matriarchLeg,
  matriarchSac,
  matriarchLink,
  matriarchClaw,
  matriarchFinger,
  nyxCrown,
  nyxSocket,
  nyxLidTop,
  nyxLidLow,
  nyxLink,
  nyxTip,
};

/** The warning colours of each piece: wings, edges, body. */
const COATS: Partial<Record<BossPieceId, Coat>> = {
  harrowHull: coat(P.scarlet, P.chalk, P.scarlet),
  harrowPod: coat(P.scarlet, P.chalk, P.vermilion),
  harrowPetal: coat(P.chalk, P.scarlet, P.chalk),
  leviathanHead: coat(P.chalk, P.scarlet, P.scarlet),
  leviathanJaw: coat(P.chalk, P.scarlet, P.chalk),
  leviathanSegment: coat(P.chalk, P.vermilion, P.scarlet),
  leviathanTail: coat(P.chalk, P.vermilion, P.scarlet),
  anvilCore: coat(P.scarlet, P.chalk, P.scarlet),
  anvilCover: coat(P.chalk, P.scarlet, P.chalk),
  anvilRing: coat(P.scarlet, P.chalk, P.scarlet),
  anvilEmitter: coat(P.chalk, P.scarlet, P.vermilion),
  eclipseShard: coat(P.scarlet, P.chalk, P.scarlet),
  eclipseHalo: coat(P.vermilion, P.chalk, P.vermilion),
  eclipseShutter: coat(P.chalk, P.scarlet, P.scarlet),
};

export const BOSS_PIECES = Object.keys(BUILDERS) as BossPieceId[];
export const PIECES_OF: Record<BossId, readonly BossPieceId[]> = {
  harrow: ['harrowHull', 'harrowPod', 'harrowPetal'],
  leviathan: ['leviathanHead', 'leviathanJaw', 'leviathanSegment', 'leviathanTail'],
  anvil: ['anvilCore', 'anvilCover', 'anvilRing', 'anvilEmitter'],
  twins: ['twinAsh', 'twinEmber'],
  eclipse: ['eclipseCore', 'eclipseShard', 'eclipseHalo', 'eclipseShutter'],
  loom: ['loomBeam', 'loomShuttle', 'loomSpindle'],
  pharos: ['pharosTower', 'pharosRoof', 'pharosHead', 'pharosBlind', 'pharosBolt', 'pharosRing', 'pharosLens'],
  matriarch: [
    'matriarchBody',
    'matriarchHead',
    'matriarchTail',
    'matriarchRib',
    'matriarchRibEnd',
    'matriarchLeg',
    'matriarchSac',
    'matriarchLink',
    'matriarchClaw',
    'matriarchFinger',
  ],
  // Echo wears the ship that the player flies, see ./bosses/echo.
  echo: [],
  nyx: ['nyxCrown', 'nyxSocket', 'nyxLidTop', 'nyxLidLow', 'nyxLink', 'nyxTip'],
};

const cache = new Map<BossPieceId, BufferGeometry>();
export const bossPiece = (id: BossPieceId): BufferGeometry => {
  let g = cache.get(id);
  if (!g) {
    const k = new Kit(COATS[id]);
    BUILDERS[id](k);
    cache.set(id, (g = k.build()));
  }
  return g;
};
