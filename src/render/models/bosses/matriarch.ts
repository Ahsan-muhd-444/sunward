import { oval, type Kit, type Paint, type Ring, type V3 } from '../../kit';
import { P } from '../paints';
import { along, banded, between, dim, GAP, PI, plate, TAU, turned } from './shared';

/**
 * MATRIARCH. An insect queen that rears up in front of the player: a crown of horns, a heart behind ribs, a striped
 * abdomen with a sting below, eggs on both sides. The front is +z. Sizes are those of the rules, before BOSS_SIZE.
 */

/** The middle of the heart. */
export const HEART: V3 = [0, 0, 1];
/** Where the arms begin: right, and mirrored left. */
export const SHOULDER: V3 = [2.95, 1.75, 0.9];
export const NECK: V3 = [0, 2.85, 0.5];
export const WAIST: V3 = [0, -2.5, -0.6];

/** A strong ball between two limbs, with a burning ring around it. */
const joint = (k: Kit, r: number, at: V3, paint: Paint = P.scarlet): void => {
  k.ball(r, paint, at, 1, undefined, 16);
};

export const matriarchBody = (k: Kit): void => {
  // Back of the chest, a bowl for the heart
  k.group(HEART, [0, 0, 0], () => {
    const rings: Ring[] = [];
    const rows = 10;
    for (let i = 0; i <= 14; i++) {
      const a = 1.85 + (i / 14) * (TAU - 3.7);
      const ring: Ring = [];
      for (const [r, dir] of [
        [3.06, 1],
        [2.8, -1],
      ] as const)
        for (let j = 0; j <= rows; j++) {
          const v = ((dir > 0 ? j / rows : 1 - j / rows) - 0.5) * 2.5;
          ring.push([Math.sin(a) * Math.cos(v) * r, Math.sin(v) * r, Math.cos(a) * Math.cos(v) * r]);
        }
      rings.push(ring);
    }
    k.loft(rings, P.scarlet, { crease: 0.8 });
    // Black inside, so that the heart is the only light
    k.ball(2.45, GAP, [0, 0, -0.5], [1, 1, 0.8], undefined, 18);
  });
  // Neck and collar
  k.tube(0.95, 1.25, 1.3, P.iron, [0, 2.75, 0.35], [PI / 2 - 0.2, 0, 0], 16);
  k.group([0, 2.75, 0.55], [0.2, 0, 0], () => {
    k.hoop(1.55, 0.36, P.scarlet, [0, 0, 0], [0, 0, 0], 32, TAU, 8);
    k.hoop(1.2, 0.12, P.ember, [0, 0.3, 0], [0, 0, 0], 32, TAU, 6);
    for (let i = 0; i < 7; i++)
      k.group([0, 0, 0], [0, (i - 3) * 0.52, 0], () => k.cone(0.24, 1.0, P.chalk, [0, 0.12, 2.2], [0.25, PI, 0], 6));
  });
  k.both((s) => {
    // Shoulders with thorns
    const [sx, sy, sz] = SHOULDER;
    joint(k, 1.12, [s * sx, sy, sz]);
    k.group([s * sx, sy + 0.25, sz], [0, 0, s * -0.55], () => {
      k.lathe(
        [
          [1.45, -0.1],
          [1.38, 0.3],
          [0.95, 0.85],
          [0.05, 1.05],
        ],
        P.chalk,
        [0, 0, 0],
        [-PI / 2, 0, 0],
        24,
        0.4,
      );
      for (const [dx, dz, r, len] of [
        [0, 0, 0.42, 1.9],
        [0.1, 0.85, 0.26, 1.1],
        [0.1, -0.85, 0.26, 1.1],
      ] as const)
        k.cone(r, len, P.scarlet, [s * dx, 0.8 + len / 2, dz], [PI / 2, 0, 0], 8);
    });
    // Branches that the eggs hang from
    banded(
      k,
      [
        [s * 1.7, 1.6, -1.6],
        [s * 3.1, 3.3, -2.6],
        [s * 4.5, 3.5, -3.0],
        [s * 4.85, 2.2, -2.8],
      ],
      (t) => 0.46 - t * 0.2,
      (t) => 0.46 - t * 0.2,
      [P.scarlet, P.scarlet, P.chalk],
      { n: 5, shape: 'tube' },
    );
    banded(
      k,
      [
        [s * 2.3, 2.1, -1.2],
        [s * 4.9, 4.2, -1.6],
        [s * 7.2, 4.0, -0.6],
        [s * 7.85, 2.2, 0.4],
      ],
      (t) => 0.5 - t * 0.24,
      (t) => 0.5 - t * 0.24,
      [P.scarlet, P.scarlet, P.chalk],
      { n: 7, shape: 'tube' },
    );
    // Hips
    joint(k, 0.95, [s * 1.7, -1.9, -0.9]);
  });
  // Waist
  banded(
    k,
    [
      [0, -1.7, -0.5],
      [0, -2.3, -0.7],
      [0, -2.9, -0.8],
    ],
    () => 1.05,
    () => 0.95,
    [P.chalk, P.scarlet],
    {
      n: 2,
      shape: 'tube',
      up: [0, 0, 1],
    },
  );
};

/** The head with the crown. It turns around the neck, which is at the origin. */
export const matriarchHead = (k: Kit): void => {
  k.loft(
    [
      oval(-1.35, 0.75, 0.55, 0.45, 0.35, 2.3),
      oval(-0.9, 0.8, 1.25, 0.95, 0.75, 2.4),
      oval(0.1, 0.8, 1.55, 1.12, 0.95, 2.5),
      oval(1.05, 0.62, 1.2, 0.92, 0.85, 2.4),
      oval(1.75, 0.35, 0.62, 0.5, 0.5, 2.3),
    ],
    plate(P.scarlet, P.scarlet),
  );
  // A pale mask with a ridge
  k.sweep(
    [
      [0, 1.75, 0.1],
      [0, 1.55, 1.0],
      [0, 0.95, 1.75],
      [0, 0.1, 2.0],
    ],
    (t) => 0.42 - t * 0.2,
    () => 0.12,
    P.chalk,
    { up: [0, 0.4, 1] },
  );
  k.both((s) => {
    // Large eyes and three small ones
    k.ball(0.62, P.core, [s * 0.98, 0.95, 0.92], [0.78, 0.95, 0.72], [0, s * 0.5, s * -0.4], 18);
    k.group([s * 0.98, 0.95, 0.92], [0, s * 0.62, 0], () =>
      k.hoop(0.64, 0.13, P.chalk, [0, 0, 0.12], [PI / 2, 0, 0], 24),
    );
    for (const [x, y, z, r] of [
      [0.36, 0.42, 1.78, 0.13],
      [0.62, 0.2, 1.5, 0.11],
      [0.5, 1.5, 1.05, 0.12],
    ] as const)
      k.ball(r, P.core, [s * x, y, z], 1, undefined, 10);
    // Mandibles
    banded(
      k,
      [
        [s * 0.8, 0.05, 1.1],
        [s * 1.7, -0.35, 1.75],
        [s * 1.55, -0.75, 2.6],
        [s * 0.4, -0.95, 3.0],
      ],
      (t) => 0.46 * (1 - t) + 0.03,
      (t) => 0.36 * (1 - t) + 0.03,
      [P.scarlet, P.chalk, P.chalk],
      { n: 3 },
    );
    // Feelers
    k.sweep(
      [
        [s * 0.55, 1.55, 0.9],
        [s * 1.8, 2.9, 1.7],
        [s * 3.7, 3.3, 1.9],
        [s * 5.2, 2.5, 2.3],
      ],
      (t) => 0.13 - t * 0.07,
      (t) => 0.13 - t * 0.07,
      P.chalk,
      { shape: 'tube' },
    );
    k.ball(0.24, P.core, [s * 5.25, 2.46, 2.32], 1, undefined, 10);
  });
  // The crown
  for (let i = -3; i <= 3; i++) {
    const long = [1.35, 1.9, 2.75, 2.2][Math.abs(i)]!;
    k.group([0, 1.05, -0.5], [-0.3, 0, i * -0.46], () =>
      banded(
        k,
        [
          [0, 0.2, 0],
          [0, 0.4 + long * 0.45, -0.32],
          [0, 0.35 + long, 0.05],
        ],
        (t) => 0.36 * (1 - t) + 0.02,
        (t) => 0.3 * (1 - t) + 0.02,
        [P.scarlet, P.chalk],
        { n: 2, up: [0, 0, 1] },
      ),
    );
  }
};

/** The abdomen, hanging from the waist at the origin and curling forward to its sting. */
export const matriarchTail = (k: Kit): void => {
  const path: V3[] = [
    [0, -0.1, -0.1],
    [0, -1.5, -1.0],
    [0, -3.2, -1.2],
    [0, -4.8, -0.2],
    [0, -5.5, 1.5],
  ];
  const n = 7;
  const wide = (t: number): number => 0.75 + 1.75 * Math.sin(Math.min(1, t * 1.06 + 0.06) * PI) ** 0.8;
  const spots = between(path, 0, 1, n + 1);
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    along(k, spots[i]!, spots[i + 1]!, (len) => {
      const [a, m, b] = [wide(t0 + 0.02), wide((t0 + t1) / 2) * 1.05, wide(t1 - 0.02)];
      k.loft(
        [
          oval(0.04, 0, a * 0.93, a * 0.86, a * 0.86, 2.2, 22),
          oval(len * 0.2, 0, a * 1.03, a * 0.96, a * 0.96, 2.2, 22),
          oval(len * 0.55, 0, m, m * 0.94, m * 0.94, 2.2, 22),
          oval(len * 0.86, 0, b * 1.02, b * 0.96, b * 0.96, 2.2, 22),
        ],
        dim(i % 2 === 0 ? P.scarlet : P.chalk, 0.95 - i * 0.075),
      );
      // Light between the rings
      k.tube(b * 0.84, b * 0.84, len * 0.34, P.ember, [0, 0, len * 0.96], [0, 0, 0], 22);
    });
  }
  // Thorns on both sides
  k.both((s) => {
    for (let i = 1; i < n; i++) {
      const [, y, z] = spots[i]!;
      const r = wide(i / n);
      k.group([s * r * 0.92, y + 0.25, z], [0, 0, s * (-PI / 2 - 0.5)], () =>
        k.cone(0.22, 0.95, dim(i % 2 ? P.scarlet : P.chalk, 0.8), [0, 0.35, 0], [PI / 2, 0, 0], 6),
      );
    }
  });
  // The sting
  banded(
    k,
    [
      [0, -5.45, 1.35],
      [0, -5.85, 2.5],
      [0, -5.75, 3.9],
      [0, -5.0, 5.0],
    ],
    (t) => 0.62 * (1 - t) + 0.02,
    (t) => 0.62 * (1 - t) + 0.02,
    [dim(P.scarlet, 0.5), dim(P.chalk, 0.55), dim(P.chalk, 0.7)],
    { n: 3, shape: 'tube', inside: P.ember },
  );
};

/** Heights of the ribs above the middle. Below it are the same ones, upside down. */
const RIBS = [1.86, 0.63] as const;
const RIB_RADIUS = 3.12;
const RIB_END = 2;

/**
 * A rib of the right side. It lies on a ball around the heart, from its hinge at the back to the middle in front.
 * `y` is its height on the ball and `tall` half of its width.
 */
const rib = (k: Kit, y: number, tall: number): void => {
  const R = RIB_RADIUS;
  const steps = 14;
  const from = 0.012;
  const to = RIB_END;
  const shell = (r: number, grow: number, a0: number, a1: number, paint: Paint): void => {
    const rings: Ring[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      const h = tall * grow * (0.86 + 0.14 * Math.sin((a / to) * PI));
      const at = (v: number, radius: number): V3 => {
        const lat = Math.asin(Math.max(-0.97, Math.min(0.97, (y + v) / R)));
        return [Math.sin(a) * Math.cos(lat) * radius, Math.sin(lat) * radius, Math.cos(a) * Math.cos(lat) * radius];
      };
      rings.push([
        at(-h, r),
        at(-h * 0.4, r + 0.06),
        at(h * 0.4, r + 0.06),
        at(h, r),
        at(h, r - 0.22),
        at(-h, r - 0.22),
      ]);
    }
    k.loft(rings, paint, { crease: 0.6 });
  };
  shell(R, 1, from, to, P.chalk);
  shell(R + 0.1, 0.42, from + 0.1, to - 0.1, P.scarlet);
  k.ball(0.5, P.scarlet, [Math.sin(to) * R * 0.92, y, Math.cos(to) * R * 0.92], 1, undefined, 12);
};
/** Where the ribs of the right side turn: the outer ones, the inner ones. */
export const RIB_HINGE = [RIBS[0], RIBS[1]].map((y): V3 => [
  Math.sin(RIB_END) * RIB_RADIUS * 0.92,
  y,
  Math.cos(RIB_END) * RIB_RADIUS * 0.92,
]) as [V3, V3];
export const matriarchRib = (k: Kit): void => rib(k, RIBS[1], 0.6);
export const matriarchRibEnd = (k: Kit): void => rib(k, RIBS[0], 0.6);

/** A long leg of the right side. The hip is at the origin. */
export const matriarchLeg = (k: Kit): void => {
  banded(
    k,
    [
      [0.2, 0.1, 0],
      [2.0, 1.9, -0.2],
      [4.3, 3.6, 0],
      [5.3, 3.9, 0.15],
    ],
    (t) => 0.58 - t * 0.16,
    (t) => 0.5 - t * 0.14,
    [P.scarlet, P.scarlet, P.chalk],
    { n: 4, up: [0, 0, 1] },
  );
  k.ball(0.62, P.scarlet, [5.4, 3.85, 0.15], 1, undefined, 14);
  k.cone(0.26, 1.2, P.chalk, [5.75, 4.65, 0.1], [PI / 2, 0, -0.35], 7);
  banded(
    k,
    [
      [5.5, 3.6, 0.15],
      [7.4, 1.6, 0.5],
      [8.6, -1.2, 1.0],
      [8.9, -4.4, 1.6],
    ],
    (t) => 0.5 * (1 - t) + 0.02,
    (t) => 0.42 * (1 - t) + 0.02,
    [P.chalk, P.scarlet, dim(P.scarlet, 0.8), dim(P.chalk, 0.75), dim(P.chalk, 0.6)],
    { n: 5, up: [0, 0, 1] },
  );
};

/** What holds an egg: four leaves of armour from above and a thorn below. The egg itself has a skin of its own. */
export const EGG = 1.62;
export const matriarchSac = (k: Kit): void => {
  turned(
    k,
    [
      [0.3, 2.5],
      [0.5, 2.2],
      [0.95, 1.85],
      [1.05, 1.6],
      [0.6, 1.45],
    ],
    P.chalk,
    { sides: 20 },
  );
  for (let i = 0; i < 4; i++)
    k.group([0, 0, 0], [0, (i / 4) * TAU + PI / 4, 0], () =>
      k.sweep(
        [
          [0, 1.95, 0.55],
          [0, 1.45, 1.35],
          [0, 0.5, 1.86],
          [0, -0.55, 1.88],
          [0, -1.15, 1.62],
        ],
        (t) => 0.5 * Math.sin((0.2 + t * 0.78) * PI) + 0.02,
        () => 0.1,
        i % 2 ? P.scarlet : P.chalk,
        { up: [0, 0.3, 1] },
      ),
    );
  turned(
    k,
    [
      [0.02, -2.6],
      [0.3, -2.0],
      [0.85, -1.62],
      [0.6, -1.4],
    ],
    P.scarlet,
    { sides: 16 },
  );
};

/** The palm of a claw. It points to +z, and the arm comes from behind. */
export const matriarchClaw = (k: Kit): void => {
  k.ball(1.02, P.scarlet, [0, 0, -0.85], [1.05, 0.9, 1], undefined, 18);
  k.hoop(0.98, 0.16, P.chalk, [0, 0, -0.35], [PI / 2, 0, 0], 28);
  k.ball(0.62, P.core, [0, 0, -0.12], [1, 0.9, 0.7], undefined, 16);
  for (const [x, a] of [
    [0, 0],
    [0.62, -0.5],
    [-0.62, 0.5],
  ] as const)
    k.cone(0.26, 1.25, P.chalk, [x, 1.15, -1.0], [PI / 2 + 0.35, 0, a], 7);
};

/** One of two fingers, the right one. It turns around the origin, which sits at the side of the palm. */
export const matriarchFinger = (k: Kit): void => {
  banded(
    k,
    [
      [0, 0, 0],
      [0.95, 0.12, 0.75],
      [0.95, 0.1, 2.0],
      [0.1, 0, 3.0],
    ],
    (t) => 0.5 * Math.sin((0.24 + t * 0.74) * PI) + 0.02,
    (t) => 0.4 * (1 - t) + 0.02,
    [P.scarlet, P.chalk, P.chalk],
    { n: 3, inside: P.ember },
  );
  k.cone(0.2, 0.8, P.scarlet, [1.35, 0.1, 1.45], [0, PI - PI / 2 - 0.3, 0], 6);
};

/** A link of an arm: one unit long along +z, about one unit wide. */
export const matriarchLink = (k: Kit): void => {
  k.loft(
    [
      oval(0.0, 0, 0.3, 0.3, 0.3, 2.2, 14),
      oval(0.1, 0, 0.44, 0.44, 0.42, 2.2, 14),
      oval(0.5, 0, 0.5, 0.54, 0.44, 2.2, 14),
      oval(0.82, 0, 0.4, 0.42, 0.38, 2.2, 14),
      oval(0.86, 0, 0.26, 0.26, 0.26, 2.2, 14),
    ],
    P.scarlet,
  );
  k.loft([oval(0.42, 0, 0.53, 0.57, 0.47, 2.2, 14), oval(0.6, 0, 0.52, 0.56, 0.46, 2.2, 14)], P.chalk);
  k.tube(0.24, 0.24, 0.34, P.ember, [0, 0, 0.94], [0, 0, 0], 10);
  k.cone(0.16, 0.5, P.chalk, [0, 0.72, 0.5], [PI / 2 + 0.3, 0, 0], 6);
};
