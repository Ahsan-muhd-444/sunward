import type { BufferGeometry } from 'three';
import type { ShipId } from '@/sim/types';
import { chamfer, fin, foil, Kit, oval, type Paint, type Ring, type V3 } from '../kit';
import { P } from './paints';

export interface EngineSpot {
  x: number;
  y: number;
  z: number;
  /** Radius of the nozzle. */
  r: number;
}

export interface ShipModel {
  geometry: BufferGeometry;
  engines: EngineSpot[];
  /** Wing tips, where the air trails start. */
  tips: V3[];
  /** Where the lance beam and bolts leave the ship. */
  muzzleZ: number;
  size: number;
}

/** Wing made of stations from root to tip: [x, y, front, back, thickness]. */
type Station = [x: number, y: number, front: number, back: number, thick: number];
const wing = (
  k: Kit,
  side: 1 | -1,
  stations: Station[],
  paint: Paint | ((x: number, z: number, ny: number) => Paint),
): void => {
  k.loft(
    stations.map(([x, y, front, back, thick]): Ring => foil(x * side, y, front, back, thick)),
    typeof paint === 'function' ? (x, _y, z, _nx, ny) => paint(Math.abs(x), z, ny) : paint,
    { crease: 0.5 },
  );
};

const nozzle = (k: Kit, x: number, y: number, z: number, r: number): EngineSpot => {
  // Bell
  k.lathe(
    [
      [r * 1.02, -0.3],
      [r * 1.12, -0.12],
      [r * 1.14, 0.02],
      [r * 1.02, 0.2],
      [r * 0.94, 0.27],
      [r * 0.86, 0.26],
    ],
    (_x, _y, zz) => (zz - z > 0.02 ? P.copper : P.mech),
    [x, y, z],
    [0, 0, 0],
    24,
  );
  // Glowing throat
  k.lathe(
    [
      [r * 0.86, 0.26],
      [r * 0.78, 0.16],
      [r * 0.6, 0.1],
      [0, 0.09],
    ],
    (px, py) => (Math.hypot(px - x, py - y) > r * 0.7 ? P.mintSoft : P.mint),
    [x, y, z],
    [0, 0, 0],
    24,
  );
  // Cooling fins around the bell
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.box(
      r * 0.1,
      r * 0.16,
      0.26,
      P.mech,
      [x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12, z + 0.02],
      [0, 0, a + Math.PI / 2],
    );
  }
  return { x, y, z: z + 0.24, r };
};

const cannon = (k: Kit, x: number, y: number, z: number, length: number, r: number): void => {
  k.tube(r * 1.7, r * 1.9, length * 0.42, P.mech, [x, y, z + length * 0.34], [0, 0, 0], 8);
  k.tube(r, r * 1.15, length * 0.8, P.steel, [x, y, z - length * 0.1], [0, 0, 0], 10);
  k.tube(r * 1.45, r * 1.45, length * 0.13, P.mech, [x, y, z - length * 0.44], [0, 0, 0], 10);
  k.tube(r * 0.7, r * 0.7, 0.02, P.mintSoft, [x, y, z - length * 0.51], [0, 0, 0], 8);
};

/** KESTREL: long nose, gull wings, twin engines and tails. */
const kestrel = (): ShipModel => {
  const k = new Kit();
  // Fuselage
  k.loft(
    [
      oval(-2.62, -0.05, 0.02, 0.02, 0.02),
      oval(-2.42, -0.05, 0.075, 0.05, 0.045, 2.2),
      oval(-2.05, -0.035, 0.155, 0.1, 0.085, 2.3),
      oval(-1.78, -0.02, 0.2, 0.135, 0.11, 2.4),
      oval(-1.7, -0.02, 0.21, 0.14, 0.115, 2.4),
      oval(-1.25, 0, 0.29, 0.2, 0.15, 2.6),
      oval(-0.7, 0.02, 0.37, 0.26, 0.19, 2.8),
      oval(-0.1, 0.04, 0.4, 0.3, 0.22, 3),
      oval(0.6, 0.05, 0.38, 0.3, 0.23, 3.2),
      oval(1.2, 0.06, 0.3, 0.24, 0.2, 3),
      oval(1.62, 0.07, 0.17, 0.13, 0.12, 2.6),
    ],
    (x, y, z, _nx, ny) => {
      if (z < -2.3) return P.dark;
      if (z < -1.7 && z > -1.8) return P.dark;
      if (ny < -0.5) return P.boneShade;
      if (Math.abs(x) < 0.12 && ny > 0.6 && z < -1.2) return P.flame;
      if (y < -0.04) return P.boneShade;
      return P.bone;
    },
  );
  // Canopy
  k.loft(
    [
      oval(-1.5, 0.13, 0.02, 0.02, 0.02),
      oval(-1.34, 0.15, 0.12, 0.09, 0.05, 2.1),
      oval(-1.05, 0.18, 0.185, 0.18, 0.06, 2.1),
      oval(-0.72, 0.21, 0.2, 0.225, 0.06, 2.1),
      oval(-0.38, 0.24, 0.175, 0.19, 0.06, 2.1),
      oval(-0.05, 0.27, 0.1, 0.1, 0.05, 2.1),
      oval(0.12, 0.28, 0.02, 0.02, 0.02),
    ],
    P.glass,
    { crease: 1 },
  );
  for (const [z, w, h, y] of [
    [-1.05, 0.192, 0.187, 0.18],
    [-0.56, 0.196, 0.215, 0.225],
  ] as const) {
    k.sweep(
      Array.from({ length: 9 }, (_, i): V3 => {
        const a = (i / 8) * Math.PI;
        return [Math.cos(a) * w, y + Math.sin(a) * h, z];
      }),
      () => 0.022,
      () => 0.014,
      P.dark,
      { shape: 'tube', up: [0, 0, 1] },
    );
  }
  // Spine with machinery between the engines
  k.loft(
    [
      chamfer(-0.02, 0.3, 0.09, 0.05, 0.05),
      chamfer(0.35, 0.33, 0.13, 0.09, 0.08),
      chamfer(1.1, 0.33, 0.12, 0.08, 0.08),
      chamfer(1.7, 0.26, 0.05, 0.03, 0.03),
    ],
    P.mech,
  );
  k.greeble({ x: [-0.1, 0.1], z: [0.15, 1.35], y: 0.41 }, 14, [0.05, 0.1], P.steel, 4);
  k.box(0.05, 0.02, 0.5, P.mintSoft, [0, 0.425, 0.62]);

  const engines: EngineSpot[] = [];
  k.both((s) => {
    // Strake from the nose into the wing
    wing(
      k,
      s,
      [
        [0.16, 0.02, -1.95, 0.3, 0.05],
        [0.3, 0.03, -1.4, 0.4, 0.07],
        [0.46, 0.05, -0.85, 0.6, 0.075],
      ],
      P.bone,
    );
    // Gull wing: up at the root, then down to the tip
    wing(
      k,
      s,
      [
        [0.3, 0.06, -0.98, 1.34, 0.12],
        [0.62, 0.13, -0.62, 1.4, 0.115],
        [0.98, 0.1, -0.2, 1.3, 0.09],
        [1.03, 0.095, -0.14, 1.285, 0.088],
        [1.2, 0.06, 0.04, 1.24, 0.08],
        [1.25, 0.05, 0.09, 1.225, 0.078],
        [1.62, -0.05, 0.46, 1.12, 0.055],
        [1.88, -0.13, 0.72, 1.05, 0.04],
      ],
      (x, z, ny) => {
        if (ny < -0.35) return P.boneShade;
        if (x > 1.03 && x < 1.2) return P.flame;
        if (x > 1.62) return P.flame;
        // Control surfaces along the back edge
        if (z > 1.04 && x > 0.62) return P.mech;
        return P.bone;
      },
    );
    // Hinge covers and vents
    k.slab(0.16, 0.05, 0.34, P.mech, [s * 0.84, 0.2, 0.72], [0.08, 0, s * -0.12]);
    for (let i = 0; i < 4; i++)
      k.box(0.13, 0.02, 0.028, P.black, [s * 0.84, 0.232, 0.6 + i * 0.075], [0.08, 0, s * -0.12]);

    // Engine nacelle
    k.loft(
      [
        chamfer(-0.62, 0.12, 0.17, 0.13, 0.15, 0.4),
        chamfer(-0.5, 0.12, 0.2, 0.16, 0.17, 0.4),
        chamfer(0, 0.14, 0.235, 0.2, 0.2, 0.45),
        chamfer(0.55, 0.15, 0.25, 0.22, 0.21, 0.5),
        chamfer(1.1, 0.15, 0.25, 0.22, 0.22, 0.55),
        chamfer(1.52, 0.15, 0.225, 0.2, 0.2, 0.55),
      ].map((ring) => ring.map(([x, y, z]): V3 => [x + s * 0.5, y, z])),
      (_x, y, z, _nx, ny) => {
        if (z > 1.12) return P.mech;
        if (z > 0.5 && z < 0.62) return P.flame;
        if (ny < -0.3 || y < 0.05) return P.boneShade;
        return P.bone;
      },
    );
    // Intake with dark throat and splitter
    k.box(0.3, 0.24, 0.06, P.black, [s * 0.5, 0.115, -0.615]);
    k.slab(0.36, 0.05, 0.3, P.flame, [s * 0.5, 0.28, -0.52], [-0.12, 0, 0]);
    k.box(0.025, 0.24, 0.12, P.steel, [s * 0.5, 0.115, -0.63]);
    engines.push(nozzle(k, s * 0.5, 0.15, 1.62, 0.23));

    // Tail fin, tilted outwards
    k.group([s * 0.66, 0.27, 0], [0, 0, s * -0.42], () => {
      k.loft(
        [
          fin(0, 0, 0.62, 1.62, 0.05),
          fin(0.3, 0, 0.88, 1.72, 0.038),
          fin(0.34, 0, 0.915, 1.735, 0.037),
          fin(0.5, 0, 1.05, 1.79, 0.03),
          fin(0.7, 0, 1.24, 1.84, 0.018),
        ],
        (_x, y) => (y > 0.52 ? P.dark : y > 0.32 ? P.flame : P.bone),
      );
      k.box(0.03, 0.03, 0.16, P.redLamp, [0, 0.71, 1.68]);
    });
    // Belly fin
    k.group([s * 0.5, -0.05, 0], [0, 0, s * Math.PI - s * 0.5], () => {
      k.loft([fin(0, 0, 0.75, 1.45, 0.035), fin(0.32, 0, 1.12, 1.58, 0.015)], P.boneShade);
    });

    cannon(k, s * 0.55, -0.02, -0.98, 0.95, 0.045);
    // Wing tip pod
    k.loft(
      [
        chamfer(0.3, -0.13, 0.015, 0.015, 0.015),
        chamfer(0.5, -0.13, 0.055, 0.05, 0.05),
        chamfer(1.05, -0.13, 0.06, 0.055, 0.055),
        chamfer(1.3, -0.13, 0.03, 0.03, 0.03),
      ].map((r) => r.map(([x, y, z]): V3 => [x + s * 1.9, y, z])),
      P.dark,
    );
    cannon(k, s * 1.24, -0.03, 0.02, 0.7, 0.035);
    k.box(0.03, 0.03, 0.09, s > 0 ? P.mint : P.redLamp, [s * 1.93, -0.07, 0.72]);
  });
  return {
    geometry: k.build(),
    engines,
    tips: [
      [1.95, -0.13, 1.2],
      [-1.95, -0.13, 1.2],
    ],
    muzzleZ: -1.6,
    size: 1.95,
  };
};

/** MISTRAL: a needle with forward-swept wings and one oversized engine. */
const mistral = (): ShipModel => {
  const k = new Kit();
  k.loft(
    [
      oval(-2.75, 0, 0.015, 0.015, 0.015),
      oval(-2.4, 0, 0.07, 0.055, 0.05, 2.1),
      oval(-1.8, 0.01, 0.14, 0.12, 0.09, 2.2),
      oval(-1.72, 0.01, 0.148, 0.127, 0.095, 2.2),
      oval(-1.1, 0.03, 0.2, 0.19, 0.13, 2.3),
      oval(-0.4, 0.05, 0.25, 0.25, 0.17, 2.5),
      oval(0.4, 0.07, 0.31, 0.3, 0.22, 2.6),
      oval(1.1, 0.08, 0.34, 0.33, 0.27, 2.4),
      oval(1.55, 0.08, 0.33, 0.32, 0.28, 2.2),
    ],
    (x, y, z, _nx, ny) => {
      if (z < -2.2 || (z < -1.72 && z > -1.82)) return P.dark;
      if (z > 1.12) return P.mech;
      if (ny < -0.4 || y < -0.04) return P.boneShade;
      if (Math.abs(x) > 0.14 && z > -1.1 && ny > 0.1 && ny < 0.75) return P.petrol;
      return P.bone;
    },
  );
  k.loft(
    [
      oval(-1.62, 0.1, 0.02, 0.02, 0.02),
      oval(-1.4, 0.12, 0.09, 0.09, 0.04, 2.1),
      oval(-1.0, 0.16, 0.135, 0.17, 0.05, 2.1),
      oval(-0.55, 0.21, 0.13, 0.17, 0.05, 2.1),
      oval(-0.1, 0.28, 0.02, 0.02, 0.02),
    ],
    P.glass,
    { crease: 1 },
  );
  // Dorsal intake and fin
  k.loft(
    [
      chamfer(-0.12, 0.36, 0.11, 0.09, 0.09, 0.5),
      chamfer(0.3, 0.38, 0.13, 0.11, 0.1, 0.5),
      chamfer(1.2, 0.36, 0.08, 0.06, 0.06, 0.5),
    ],
    P.petrol,
  );
  k.box(0.15, 0.12, 0.03, P.black, [0, 0.36, -0.13]);
  k.loft(
    [
      fin(0.36, 0, 0.45, 1.62, 0.045),
      fin(0.7, 0, 0.86, 1.78, 0.032),
      fin(0.76, 0, 0.93, 1.8, 0.03),
      fin(1.02, 0, 1.26, 1.9, 0.014),
    ],
    (_x, y) => (y > 0.76 ? P.amber : P.bone),
  );
  const engines: EngineSpot[] = [];
  engines.push(nozzle(k, 0, 0.08, 1.62, 0.3));
  k.both((s) => {
    // Forward-swept wing
    wing(
      k,
      s,
      [
        [0.18, 0.04, 0.0, 1.35, 0.1],
        [0.5, 0.06, -0.1, 1.1, 0.085],
        [0.9, 0.09, -0.28, 0.72, 0.065],
        [0.96, 0.095, -0.31, 0.66, 0.062],
        [1.12, 0.105, -0.39, 0.52, 0.055],
        [1.18, 0.11, -0.42, 0.46, 0.052],
        [1.72, 0.15, -0.72, -0.12, 0.028],
      ],
      (x, z, ny) => {
        if (ny < -0.35) return P.boneShade;
        if (x > 0.96 && x < 1.12) return P.amber;
        if (x > 1.18) return P.petrol;
        if (z > 0.95) return P.mech;
        return P.bone;
      },
    );
    // Canard
    wing(
      k,
      s,
      [
        [0.1, 0.02, -1.95, -1.55, 0.03],
        [0.52, 0.0, -1.78, -1.5, 0.012],
      ],
      P.petrol,
    );
    // Small side engine under the wing root
    k.loft(
      [
        chamfer(-0.35, -0.08, 0.1, 0.09, 0.09, 0.5),
        chamfer(0.3, -0.08, 0.13, 0.12, 0.12, 0.5),
        chamfer(1.15, -0.07, 0.12, 0.11, 0.11, 0.5),
      ].map((r) => r.map(([x, y, z]): V3 => [x + s * 0.5, y, z])),
      (_x, _y, z) => (z > 0.75 ? P.mech : P.bone),
    );
    k.box(0.16, 0.14, 0.03, P.black, [s * 0.5, -0.08, -0.36]);
    engines.push(nozzle(k, s * 0.5, -0.07, 1.2, 0.12));
    // Wing tip blade
    k.loft(
      [
        chamfer(-1.35, 0.15, 0.01, 0.01, 0.01),
        chamfer(-0.9, 0.15, 0.035, 0.035, 0.035),
        chamfer(-0.2, 0.15, 0.04, 0.04, 0.04),
        chamfer(0.15, 0.15, 0.015, 0.015, 0.015),
      ].map((r) => r.map(([x, y, z]): V3 => [x + s * 1.74, y, z])),
      P.dark,
    );
    cannon(k, s * 0.3, -0.06, -0.72, 0.9, 0.035);
    k.box(0.025, 0.025, 0.12, s > 0 ? P.mint : P.redLamp, [s * 1.74, 0.2, -0.5]);
    // Lower fin
    k.group([s * 0.24, -0.1, 0], [0, 0, s * Math.PI - s * 0.75], () => {
      k.loft([fin(0, 0, 0.7, 1.5, 0.03), fin(0.42, 0, 1.12, 1.68, 0.012)], P.petrol);
    });
  });
  return {
    geometry: k.build(),
    engines,
    tips: [
      [1.76, 0.15, 0.1],
      [-1.76, 0.15, 0.1],
    ],
    muzzleZ: -1.5,
    size: 1.8,
  };
};

/** BASTION: armour plates, four engines and the big gun in the middle. */
const bastion = (): ShipModel => {
  const k = new Kit();
  k.loft(
    [
      chamfer(-1.75, -0.02, 0.2, 0.09, 0.1, 0.4),
      chamfer(-1.5, 0, 0.36, 0.17, 0.17, 0.4),
      chamfer(-0.8, 0.03, 0.55, 0.27, 0.25, 0.4),
      chamfer(-0.75, 0.03, 0.55, 0.27, 0.25, 0.4),
      chamfer(0.3, 0.05, 0.66, 0.34, 0.3, 0.42),
      chamfer(1.15, 0.06, 0.62, 0.32, 0.3, 0.45),
      chamfer(1.55, 0.06, 0.5, 0.25, 0.25, 0.45),
    ],
    (x, y, z, _nx, ny) => {
      if (z > 1.15) return P.mech;
      if (ny < -0.4 || y < -0.05) return P.boneShade;
      if (Math.abs(x) < 0.3 && ny > 0.7 && z > -0.75 && z < 0.3) return P.boneShade;
      return P.bone;
    },
  );
  // The lance runs through the whole ship
  k.tube(0.1, 0.12, 2.2, P.steel, [0, 0.02, -1.55], [0, 0, 0], 14);
  k.tube(0.155, 0.155, 0.26, P.mech, [0, 0.02, -2.5], [0, 0, 0], 14);
  k.tube(0.07, 0.07, 0.03, P.mint, [0, 0.02, -2.64], [0, 0, 0], 12);
  for (let i = 0; i < 5; i++)
    k.hoop(0.15, 0.028, i % 2 ? P.mech : P.copper, [0, 0.02, -2.2 + i * 0.16], [Math.PI / 2, 0, 0], 18);
  k.both((s) =>
    k.loft(
      [chamfer(-2.35, 0.02, 0.03, 0.05, 0.05), chamfer(-1.45, 0.02, 0.07, 0.12, 0.12)].map((r) =>
        r.map(([x, y, z]): V3 => [x + s * 0.2, y, z]),
      ),
      P.flame,
    ),
  );
  // Cockpit, set back and well protected
  k.loft(
    [
      oval(-0.95, 0.24, 0.02, 0.02, 0.02),
      oval(-0.78, 0.26, 0.17, 0.09, 0.05, 2.6),
      oval(-0.4, 0.3, 0.22, 0.17, 0.05, 2.6),
      oval(0.0, 0.36, 0.17, 0.12, 0.05, 2.6),
      oval(0.2, 0.38, 0.02, 0.02, 0.02),
    ],
    P.glass,
    { crease: 1 },
  );
  k.slab(0.56, 0.12, 0.8, P.flame, [0, 0.42, 0.62], [0.05, 0, 0]);
  k.greeble({ x: [-0.2, 0.2], z: [0.35, 0.95], y: 0.47 }, 12, [0.06, 0.12], P.mech, 9);
  k.box(0.26, 0.02, 0.05, P.mintSoft, [0, 0.49, 1.03]);

  const engines: EngineSpot[] = [];
  k.both((s) => {
    // Short, thick wing
    wing(
      k,
      s,
      [
        [0.5, 0.04, -0.72, 1.05, 0.2],
        [0.95, 0.03, -0.48, 1.02, 0.17],
        [1.0, 0.03, -0.45, 1.015, 0.168],
        [1.16, 0.02, -0.37, 0.99, 0.158],
        [1.21, 0.02, -0.34, 0.98, 0.154],
        [1.7, -0.02, -0.1, 0.85, 0.11],
      ],
      (x, z, ny) => {
        if (ny < -0.35) return P.boneShade;
        if (x > 1.0 && x < 1.16) return P.amber;
        if (z > 0.8) return P.mech;
        return P.bone;
      },
    );
    // Shoulder armour
    k.group([s * 0.72, 0.3, -0.35], [0.12, s * 0.12, s * -0.32], () => {
      k.slab(0.46, 0.13, 1.15, P.bone, [0, 0, 0], [0, 0, 0], 0.72);
      k.slab(0.2, 0.05, 0.5, P.flame, [0, 0.085, -0.12], [0, 0, 0], 0.75);
    });
    // Big wing pod with missile tubes
    k.loft(
      [
        chamfer(-0.95, -0.02, 0.1, 0.1, 0.1, 0.45),
        chamfer(-0.75, -0.02, 0.2, 0.19, 0.19, 0.45),
        chamfer(0.75, -0.02, 0.22, 0.2, 0.2, 0.45),
        chamfer(1.15, -0.02, 0.14, 0.13, 0.13, 0.45),
      ].map((r) => r.map(([x, y, z]): V3 => [x + s * 1.82, y, z])),
      (_x, _y, z, _nx, ny) => (z < -0.72 ? P.dark : ny < -0.4 ? P.boneShade : z > 0.72 ? P.mech : P.bone),
    );
    for (const [dx, dy] of [
      [-0.07, 0.06],
      [0.07, 0.06],
      [-0.07, -0.08],
      [0.07, -0.08],
    ] as const)
      k.tube(0.045, 0.045, 0.12, P.black, [s * 1.82 + dx, dy - 0.02, -0.92], [0, 0, 0], 10);
    k.slab(0.24, 0.05, 0.7, P.amber, [s * 1.82, 0.2, 0.05]);
    k.box(0.04, 0.04, 0.12, s > 0 ? P.mint : P.redLamp, [s * 2.06, 0.02, 0.3]);

    // Engines: a large and a small one on each side
    k.tube(0.29, 0.31, 0.95, P.mech, [s * 0.42, 0.09, 1.15], [0, 0, 0], 18);
    k.tube(0.2, 0.22, 0.8, P.mech, [s * 0.98, 0.06, 1.0], [0, 0, 0], 16);
    engines.push(nozzle(k, s * 0.42, 0.09, 1.66, 0.27), nozzle(k, s * 0.98, 0.06, 1.42, 0.18));
    // Low side fins
    k.group([s * 1.86, 0.14, 0], [0, 0, s * -0.3], () => {
      k.loft([fin(0, 0, 0.45, 1.25, 0.045), fin(0.42, 0, 0.8, 1.4, 0.02)], (_x, y) => (y > 0.28 ? P.flame : P.bone));
    });
    cannon(k, s * 1.32, -0.06, -0.62, 1.05, 0.055);
  });
  return {
    geometry: k.build(),
    engines,
    tips: [
      [2.05, 0, 1.2],
      [-2.05, 0, 1.2],
    ],
    muzzleZ: -2.7,
    size: 2.1,
  };
};

const cache = new Map<ShipId, ShipModel>();
const BUILDERS: Record<ShipId, () => ShipModel> = { kestrel, mistral, bastion };

export const shipModel = (id: ShipId): ShipModel => {
  let m = cache.get(id);
  if (!m) cache.set(id, (m = BUILDERS[id]()));
  return m;
};

/** The small helpers that fly next to the ship. */
export const droneGeometry = (): BufferGeometry => {
  const k = new Kit();
  k.loft(
    [
      oval(-0.42, 0, 0.02, 0.02, 0.02),
      oval(-0.2, 0, 0.12, 0.09, 0.09, 2.4),
      oval(0.15, 0, 0.15, 0.11, 0.11, 2.6),
      oval(0.36, 0, 0.09, 0.07, 0.07, 2.4),
    ],
    (_x, _y, z) => (z < -0.2 ? P.dark : P.bone),
  );
  k.both((s) => {
    k.loft([foil(s * 0.1, 0, -0.14, 0.26, 0.04), foil(s * 0.42, 0.05, 0.08, 0.3, 0.012)], P.flame);
    k.box(0.03, 0.16, 0.2, P.mech, [s * 0.42, 0.05, 0.18]);
  });
  k.ball(0.065, P.mint, [0, 0.075, -0.1]);
  k.tube(0.07, 0.07, 0.03, P.mint, [0, 0, 0.36], [0, 0, 0], 12);
  return k.build();
};
