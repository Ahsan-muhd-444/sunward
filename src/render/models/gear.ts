import type { BufferGeometry } from 'three';
import type { Player, PowerId, ShipId } from '@/sim/types';
import { ownedPowers } from '@/sim/cards';
import { chamfer, fin, foil, Kit, type Paint, type V3 } from '../kit';
import { P } from './paints';
import type { EngineSpot } from './playerShips';

/**
 * Parts that are mounted on the plane when it gets a new power. Everybody should see from far away what the
 * plane can do, so the parts sit on top, where the camera looks, and they are a little larger than they have to be.
 */
export type GearId = PowerId | 'canards' | 'blades' | 'crown' | 'fusion';

/** Where parts can be mounted. All places are for the right side. */
interface Mounts {
  /** Outer end of the wing. */
  tip: V3;
  /** Top of the wing, half way out. */
  wing: V3;
  /** Front edge of the wing. */
  edge: V3;
  /** Next to the nose. */
  cheek: V3;
  /** Top of the nose, in the middle. */
  nose: V3;
  /** Tip of the gun in the middle. */
  gun: V3;
  /** Where the wing meets the body. */
  shoulder: V3;
  /** Behind the cockpit, in the middle. */
  spine: V3;
  /** Between the tail fins, in the middle. */
  tail: V3;
}

const MOUNTS: Record<ShipId, Mounts> = {
  kestrel: {
    tip: [1.86, -0.1, 0.85],
    wing: [1.12, 0.17, 0.62],
    edge: [0.98, 0.16, -0.2],
    cheek: [0.27, 0.02, -1.75],
    nose: [0, 0.16, -1.75],
    gun: [0, -0.02, -2.6],
    shoulder: [0.5, 0.4, 0.1],
    spine: [0, 0.5, 0.35],
    tail: [0, 0.42, 1.35],
  },
  mistral: {
    tip: [1.7, 0.16, -0.4],
    wing: [1.0, 0.2, 0.2],
    edge: [0.95, 0.18, -0.3],
    cheek: [0.24, 0.02, -1.6],
    nose: [0, 0.16, -1.8],
    gun: [0, 0, -2.7],
    shoulder: [0.46, 0.26, 0.35],
    spine: [0, 0.56, 0.1],
    tail: [0, 0.46, 1.2],
  },
  bastion: {
    tip: [2.05, 0.02, 0.1],
    wing: [1.36, 0.22, 0.35],
    edge: [1.3, 0.2, -0.4],
    cheek: [0.42, 0.1, -1.6],
    nose: [0, 0.3, -1.3],
    gun: [0, 0.02, -2.7],
    shoulder: [0.72, 0.46, -0.3],
    spine: [0, 0.58, 0.4],
    tail: [0, 0.5, 1.25],
  },
};

const gold: Paint = { color: 0xffb93e, metal: 1, rough: 0.2, panel: 0.1 };
const goldLight: Paint = { color: 0xffc24a, glow: 3.4 };
const chrome: Paint = { color: 0xf2f8fa, metal: 1, rough: 0.05, panel: 0 };
const ice: Paint = { color: 0x9fe4ff, glow: 2.6 };
const heart: Paint = { color: 0xff8a3c, glow: 5.5 };
const night: Paint = { color: 0x020304, metal: 0.4, rough: 0.08, panel: 0 };

const barrel = (k: Kit, [x, y, z]: V3, length: number, r: number, tip: Paint = P.mint): void => {
  k.tube(r * 1.75, r * 1.95, length * 0.4, P.mech, [x, y, z + length * 0.32], [0, 0, 0], 10);
  k.tube(r, r * 1.2, length * 0.85, P.steel, [x, y, z - length * 0.08], [0, 0, 0], 10);
  k.tube(r * 1.55, r * 1.55, length * 0.14, P.flame, [x, y, z - length * 0.46], [0, 0, 0], 10);
  k.tube(r * 0.85, r * 0.85, 0.03, tip, [x, y, z - length * 0.54], [0, 0, 0], 10);
};

/** A piece of wing that reaches further out, with a gun at its end. */
const outrigger = (k: Kit, s: 1 | -1, [x, y, z]: V3, to: number): void => {
  k.loft(
    [
      foil((x - 0.22) * s, y, z - 0.34, z + 0.42, 0.06),
      foil(((x + to) / 2) * s, y + 0.03, z - 0.26, z + 0.36, 0.055),
      foil((to + 0.12) * s, y + 0.05, z - 0.14, z + 0.3, 0.04),
    ],
    (px) => (Math.abs(px) > to - 0.12 ? P.flame : P.bone),
    { crease: 0.5 },
  );
};

type Build = (k: Kit, m: Mounts, rank: number) => void;

const BUILD: Record<GearId, Build | null> = {
  wings: (k, { tip }, rank) =>
    k.both((s) => {
      const r = rank === 3 ? 0.092 : 0.066;
      const length = rank === 3 ? 1.5 : 1.25;
      const [x, y, z] = tip;
      const out = rank === 1 ? 2.3 : 2.8;
      outrigger(k, s, tip, out);
      barrel(k, [out * s, y + 0.07, z - 0.35], length, r);
      if (rank > 1) barrel(k, [Math.max(1.9, x) * s, y + 0.1, z - 0.4], length, r);
      if (rank === 3)
        for (const at of [out, Math.max(1.9, x)])
          for (let i = 0; i < 3; i++)
            k.hoop(r * 1.9, 0.02, P.mintSoft, [at * s, y + 0.08, z - 0.5 - i * 0.16], [Math.PI / 2, 0, 0], 14, 7, 5);
    }),

  tempo: (k, { cheek: [x, y, z] }, rank) =>
    k.both((s) => {
      k.tube(0.085, 0.1, 0.95, P.mech, [x * s, y, z], [0, 0, 0], 10);
      k.tube(0.05, 0.05, 0.36, P.steel, [x * s, y, z - 0.62], [0, 0, 0], 8);
      for (let i = 0; i < 1 + rank * 2; i++)
        k.hoop(0.098, 0.016, P.mint, [x * s, y, z + 0.38 - i * 0.115], [Math.PI / 2, 0, 0], 12, 7, 5);
    }),

  heavy: (k, { gun: [, y, z] }, rank) => {
    const r = 0.1 + rank * 0.03;
    k.tube(r, r * 1.15, 1.3, P.mech, [0, y + 0.02, z + 0.35], [0, 0, 0], 12);
    for (const at of [-0.28, -0.05]) k.tube(r * 1.5, r * 1.5, 0.13, P.steel, [0, y + 0.02, z + at], [0, 0, 0], 12);
    k.both((s) => k.box(0.05, r * 1.5, 0.4, P.flame, [s * r * 1.35, y + 0.02, z - 0.16]));
    k.tube(r * 0.75, r * 0.75, 0.03, P.mint, [0, y + 0.02, z - 0.36], [0, 0, 0], 12);
  },

  ricochet: (k, { edge: [x, y, z] }, rank) =>
    k.both((s) => {
      for (let i = 0; i < rank; i++)
        k.gem(0.14, chrome, [(x - i * 0.27) * s, y + 0.1 + i * 0.03, z - i * 0.26], [1, 1.5, 1], [0.4, 0.6 * s, 0.3]);
    }),

  burn: (k, { cheek: [x, y, z] }, rank) =>
    k.both((s) => {
      const r = 0.055 + rank * 0.018;
      k.lathe(
        [
          [r * 0.8, 0.3],
          [r, 0.05],
          [r * 1.6, -0.18],
          [r * 1.35, -0.17],
          [0, 0.02],
        ],
        (_x, _y, pz) => (pz < z - 0.5 ? P.copper : P.mech),
        [(x + 0.2) * s, y - 0.02, z - 0.4],
        [0, 0, 0],
        14,
      );
      k.ball(r * 0.9, P.mint, [(x + 0.2) * s, y - 0.02, z - 0.5]);
    }),

  focus: (k, { nose: [, y, z] }, rank) => {
    for (let i = 0; i < rank; i++) {
      const r = 0.17 + i * 0.07;
      k.hoop(r, 0.024, i === 0 ? P.mint : P.steel, [0, y + 0.22, z - i * 0.26], [Math.PI / 2, 0, 0], 26, 7, 6);
    }
    k.box(0.05, 0.2, 0.1, P.mech, [0, y + 0.03, z]);
  },

  shatter: (k, { wing: [x, y, z] }, rank) =>
    k.both((s) => {
      for (let i = 0; i < 1 + rank; i++)
        k.cone(
          0.055,
          0.46,
          (_x, _y, pz) => (pz > z + 0.92 ? P.flame : P.chalk),
          [(x - 0.35 + i * 0.24) * s, y - 0.02, z + 0.78],
          [Math.PI - 0.25, s * 0.25, 0],
          5,
        );
    }),

  wingmen: null,
  moons: null,

  rack: (k, { wing: [x, y, z] }, rank) =>
    k.both((s) => {
      for (let pod = 0; pod < rank; pod++) {
        const px = (x + (pod === 0 ? 0 : pod === 1 ? -0.34 : 0.34)) * s;
        const pz = z + (pod === 0 ? 0 : 0.12);
        k.loft(
          [
            chamfer(-0.52, 0, 0.13, 0.11, 0.11, 0.35),
            chamfer(-0.3, 0, 0.15, 0.13, 0.12, 0.35),
            chamfer(0.36, 0, 0.13, 0.11, 0.11, 0.35),
          ].map((ring) => ring.map(([a, b, c]): V3 => [a + px, b + y + 0.12, c + pz])),
          (_x, _y, c) => (c < pz - 0.36 ? P.dark : c < pz - 0.2 ? P.flame : P.bone),
        );
        for (const [dx, dy] of [
          [-0.055, 0.05],
          [0.055, 0.05],
          [0, -0.045],
        ] as const)
          k.cone(0.042, 0.16, P.amber, [px + dx, y + 0.12 + dy, pz - 0.56], [0, 0, 0], 8);
      }
    }),

  storm: (k, { tail: [, y, z] }, rank) => {
    k.tube(0.05, 0.07, 0.62, P.mech, [0, y + 0.28, z], [Math.PI / 2, 0, 0], 10);
    for (let i = 0; i < 2 + rank; i++)
      k.hoop(0.19 - i * 0.026, 0.03, P.copper, [0, y + 0.1 + i * 0.1, z], [0, 0, 0], 20, 7, 6);
    k.ball(0.12 + rank * 0.02, P.mint, [0, y + 0.66, z], 1, undefined, 14);
  },

  cells: (k, { shoulder: [x, y, z] }, rank) =>
    k.both((s) => {
      for (let i = 0; i < rank; i++) {
        const at: V3 = [(x + i * 0.05) * s, y - i * 0.04, z + 0.05 + i * 0.44];
        k.ball(0.17, P.glass, at, [1, 0.7, 1], undefined, 14);
        k.hoop(0.185, 0.028, P.mint, [at[0], at[1] + 0.01, at[2]], [0, 0, 0], 22, 7, 6);
      }
    }),

  nanites: (k, { tail: [, y, z] }, rank) =>
    k.both((s) => {
      for (let i = 0; i < rank; i++) {
        const at: V3 = [s * (0.2 + i * 0.13), y - 0.02 - i * 0.03, z - 0.38];
        k.tube(0.055, 0.055, 0.34, P.bone, at, [0, 0, 0], 10);
        k.box(0.03, 0.03, 0.24, { color: 0x9ff29a, glow: 3 }, [at[0], at[1] + 0.05, at[2]]);
      }
    }),

  mirror: (k, { edge: [x, y, z] }, rank) =>
    k.both((s) => {
      for (let i = 0; i < rank; i++)
        k.slab(
          0.5,
          0.05,
          0.24,
          chrome,
          [(x + 0.18 - i * 0.05) * s, y + 0.14 + i * 0.09, z + 0.02 + i * 0.2],
          [-0.75, s * -0.55, 0],
        );
    }),

  phase: (k, { wing: [x, y, z] }, rank) =>
    k.both((s) => {
      const r = 0.1 + rank * 0.018;
      const at: V3 = [(x + 0.28) * s, y - 0.08, z + 0.5];
      k.tube(r, r * 1.15, 0.6, P.petrol, at, [0, 0, 0], 12);
      k.tube(r * 1.25, r * 1.1, 0.14, P.copper, [at[0], at[1], at[2] + 0.34], [0, 0, 0], 12);
      k.tube(r * 0.9, r * 0.9, 0.03, P.mint, [at[0], at[1], at[2] + 0.41], [0, 0, 0], 12);
    }),

  rebirth: (k, { spine: [, y, z] }, rank) => {
    k.ball(0.15 + rank * 0.018, heart, [0, y + 0.05, z], 1, undefined, 14);
    for (let i = 0; i < rank; i++) k.hoop(0.25, 0.022, gold, [0, y + 0.05, z], [0.3 + i * 1.05, 0, i * 1.05], 24, 7, 6);
  },

  reflex: (k, { shoulder: [x, y, z] }, rank) =>
    k.both((s) => {
      for (let i = 0; i < rank; i++)
        k.sweep(
          [
            [x * 0.6 * s, y, z + 0.2 + i * 0.2],
            [x * 1.1 * s, y + 0.28, z + 0.5 + i * 0.22],
            [x * 1.5 * s, y + 0.42, z + 1.0 + i * 0.24],
          ],
          (t) => 0.028 * (1 - t * 0.6),
          (t) => 0.028 * (1 - t * 0.6),
          (_x, py) => (py > y + 0.38 ? P.whiteLamp : P.steel),
          { shape: 'tube' },
        );
    }),

  hole: (k, { tail: [, y, z] }, rank) => {
    const r = 0.15 + rank * 0.025;
    k.ball(r, night, [0, y + 0.16, z + 0.32], 1, undefined, 16);
    k.hoop(r * 1.55, 0.024, goldLight, [0, y + 0.16, z + 0.32], [0.45, 0, 0], 28, 7, 6);
    k.hoop(r * 1.95, 0.012, P.mintSoft, [0, y + 0.16, z + 0.32], [0.45, 0, 0], 28, 7, 5);
  },

  sunray: (k, { nose: [, y, z] }, rank) => {
    const r = 0.17 + rank * 0.03;
    k.lathe(
      [
        [r * 0.5, 0.36],
        [r * 0.8, 0.2],
        [r * 1.25, -0.16],
        [r * 1.05, -0.14],
        [0, 0.06],
      ],
      gold,
      [0, y + 0.16, z - 0.35],
      [0, 0, 0],
      18,
    );
    k.ball(r * 0.72, { color: 0xffe08a, glow: 6 }, [0, y + 0.16, z - 0.42], 1, undefined, 14);
  },

  stasis: (k, { tail: [, y, z] }, rank) => {
    for (let i = 0; i < 1 + rank; i++) {
      const a = (i / (1 + rank)) * Math.PI * 2;
      k.gem(0.13, ice, [Math.sin(a) * 0.15, y + 0.2, z + 0.32 + Math.cos(a) * 0.15], [0.7, 2, 0.7], [0.2, a, 0.25]);
    }
    k.hoop(0.3, 0.026, chrome, [0, y + 0.08, z + 0.32], [0, 0, 0], 26, 7, 6);
  },

  overcharge: (k, { shoulder: [x, y, z] }, rank) =>
    k.both((s) => {
      for (let i = 0; i < rank; i++) {
        const at: V3 = [(x - 0.16 + i * 0.16) * s, y + 0.02, z + 0.95];
        k.tube(0.07, 0.07, 0.5, { color: 0xffa52e, glow: 2.4 }, at, [0, 0, 0], 10);
        for (const dz of [-0.24, 0, 0.24])
          k.tube(0.085, 0.085, 0.05, P.mech, [at[0], at[1], at[2] + dz], [0, 0, 0], 10);
      }
    }),

  // The plane itself grows as well. First small wings at the nose, then a second pair of large ones, then gold.
  canards: (k, { cheek: [x, y, z], tail: [, ty, tz] }) =>
    k.both((s) => {
      k.loft(
        [
          foil(x * 0.6 * s, y + 0.04, z - 0.05, z + 0.5, 0.05),
          foil((x + 0.42) * s, y + 0.08, z + 0.2, z + 0.58, 0.035),
          foil((x + 0.72) * s, y + 0.12, z + 0.44, z + 0.64, 0.014),
        ],
        (px) => (Math.abs(px) > x + 0.5 ? P.amber : P.flame),
        { crease: 0.5 },
      );
      k.group([s * 0.3, ty - 0.08, tz], [0, 0, s * -0.7], () => {
        k.loft([fin(0, 0, -0.35, 0.5, 0.05), fin(0.5, 0, 0.1, 0.72, 0.03), fin(0.92, 0, 0.5, 0.86, 0.012)], (_x, py) =>
          py > ty + 0.35 ? P.amber : P.flame,
        );
      });
    }),
  blades: (k, { wing: [x, y, z] }) =>
    k.both((s) => {
      k.loft(
        [
          foil(x * 0.55 * s, y - 0.2, z - 0.1, z + 0.95, 0.1),
          foil((x + 0.45) * s, y - 0.26, z + 0.5, z + 1.25, 0.075),
          foil((x + 1.15) * s, y - 0.2, z + 1.15, z + 1.62, 0.045),
          foil((x + 1.55) * s, y - 0.08, z + 1.62, z + 1.86, 0.014),
        ],
        (px) =>
          Math.abs(px) > x + 0.95 ? P.flame : Math.abs(px) > x + 0.3 && Math.abs(px) < x + 0.55 ? P.amber : P.bone,
        { crease: 0.5 },
      );
      k.box(0.05, 0.05, 0.2, P.mint, [(x + 1.5) * s, y - 0.06, z + 1.7]);
    }),
  crown: (k, { tip: [x], spine: [, sy, sz] }) => {
    k.both((s) => {
      for (let i = 0; i < 3; i++) {
        const a = 0.55 + i * 0.42;
        k.sweep(
          [
            [s * 0.42, sy - 0.1, sz + 0.5],
            [s * (0.42 + Math.cos(a) * 0.95), sy + 0.12 + i * 0.05, sz + 0.75 + Math.sin(a) * 0.7],
            [s * (0.42 + Math.cos(a) * 1.9), sy + 0.1 + i * 0.12, sz + 1.0 + Math.sin(a) * 1.75],
          ],
          (t) => 0.2 * (1 - t) ** 0.6 * Math.min(1, 0.35 + t * 2.2) + 0.006,
          (t) => 0.035 * (1 - t) + 0.004,
          (px) => (Math.abs(px) > x * 0.82 ? goldLight : gold),
        );
      }
    });
    k.hoop(0.62, 0.028, goldLight, [0, sy + 0.12, sz + 0.55], [0, 0, 0], 44);
  },
  fusion: (k, { gun: [, y, z], nose: [, ny, nz] }) => {
    for (let i = 0; i < 4; i++)
      k.hoop(
        0.2 + i * 0.05,
        0.026,
        i % 2 ? gold : goldLight,
        [0, y + 0.04, z + 0.3 + i * 0.26],
        [Math.PI / 2, 0, 0],
        24,
        7,
        6,
      );
    k.both((s) =>
      k.sweep(
        [
          [s * 0.3, ny - 0.06, nz + 0.7],
          [s * 0.3, ny - 0.02, nz - 0.2],
          [s * 0.12, ny - 0.1, nz - 0.95],
        ],
        (t) => 0.05 * (1 - t * 0.7),
        () => 0.028,
        gold,
      ),
    );
  },
};

const cache = new Map<string, BufferGeometry>();

/** Null for powers that are something of their own, like the moons. */
export const gearGeometry = (ship: ShipId, id: GearId, rank: number): BufferGeometry | null => {
  const build = BUILD[id];
  if (!build) return null;
  const key = `${ship} ${id} ${rank}`;
  let g = cache.get(key);
  if (!g) {
    const k = new Kit();
    build(k, MOUNTS[ship], rank);
    cache.set(key, (g = k.build()));
  }
  return g;
};

/** Engines that some parts bring along. */
export const gearEngines = (ship: ShipId, id: GearId, rank: number): EngineSpot[] => {
  if (id !== 'phase') return [];
  const [x, y, z] = MOUNTS[ship].wing;
  return [1, -1].map((s) => ({ x: (x + 0.28) * s, y: y - 0.08, z: z + 0.92, r: 0.09 + rank * 0.016 }));
};

/** How far the plane has grown, by the sum of all its ranks. */
export const growth = (p: Pick<Player, 'powers'>): number => {
  const ranks = ownedPowers(p).reduce((sum, id) => sum + p.powers[id]!, 0);
  return [4, 10, 18].filter((n) => ranks >= n).length;
};

/** Everything that has to be on the plane now, with ranks. */
export const gearOf = (p: Pick<Player, 'powers' | 'fused' | 'weapon'>): Map<GearId, number> => {
  const list = new Map<GearId, number>(ownedPowers(p).map((id) => [id, p.powers[id]!]));
  (['canards', 'blades', 'crown'] as const).slice(0, growth(p)).forEach((id) => list.set(id, 1));
  if (p.fused === p.weapon) list.set('fusion', 1);
  return list;
};
