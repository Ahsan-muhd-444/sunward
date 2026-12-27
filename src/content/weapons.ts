import type { FriendlyShot, PowerId, WeaponId } from '@/sim/types';

const deg = (d: number): number => (d * Math.PI) / 180;

export interface Muzzle {
  /** Offset from the ship. */
  x: number;
  z: number;
  /** Heading of the shot. Positive goes left. */
  angle: number;
  dmg: number;
  kind: FriendlyShot;
  speed: number;
  life: number;
  pierce: number;
  r: number;
  /** Sets fire to what it hits, with this much damage per second. */
  burn?: number;
  /** Breaks into this many smaller ones when it hits. */
  split?: number;
  /** Leaves its whole path burning. */
  trail?: boolean;
}

export interface GunLevel {
  interval: number;
  muzzles: Muzzle[];
  /** Seconds between extra rockets. 0 means none. */
  rocket: number;
}

export interface LanceLevel {
  dps: number;
  width: number;
  /** How many targets the beam goes through. */
  pierce: number;
  /** Not even shields and armour stop it. */
  unstoppable?: boolean;
}

export interface ArcLevel {
  interval: number;
  dmg: number;
  /** How often the lightning jumps on after the first target. */
  jumps: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  text: string;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pulse: { id: 'pulse', name: 'Pulse', text: 'Straight and reliable. Level 3 adds a rocket.' },
  scatter: { id: 'scatter', name: 'Scatter', text: 'A wide fan. Best up close.' },
  lance: { id: 'lance', name: 'Lance', text: 'A steady beam that goes through targets.' },
  arc: { id: 'arc', name: 'Arc', text: 'Lightning that finds its own targets and jumps on.' },
  disc: { id: 'disc', name: 'Disc', text: 'Blades that fly out, come back and hit twice.' },
  swarm: { id: 'swarm', name: 'Swarm', text: 'Bursts of tiny missiles that hunt on their own.' },
  rail: { id: 'rail', name: 'Rail', text: 'One heavy shot that goes through everything.' },
};

export const WEAPON_ORDER: readonly WeaponId[] = ['pulse', 'scatter', 'lance', 'arc', 'disc', 'swarm', 'rail'];
export const MAX_LEVEL = 5;
/** Only a weapon that has melted together with its partner gets this far. */
export const SUPER_LEVEL = MAX_LEVEL + 1;

const bolt = (x: number, dmg: number, angle = 0, z = -1.4, pierce = 0): Muzzle => ({
  x,
  z,
  angle: deg(angle),
  dmg,
  kind: 'bolt',
  speed: 92,
  life: 1,
  pierce,
  r: 0.34,
});

const pellet = (angle: number, dmg: number): Muzzle => ({
  x: -Math.sin(deg(angle)) * 0.9,
  z: -1.3,
  angle: deg(angle),
  dmg,
  kind: 'pellet',
  speed: 74,
  life: 0.62,
  pierce: 0,
  r: 0.38,
});

const flame = (angle: number, dmg: number): Muzzle => ({
  ...pellet(angle, dmg),
  kind: 'flame',
  speed: 66,
  life: 0.6,
  r: 0.75,
  burn: 34,
});

/** A blade. `DISC` below says how far it flies before it comes back. */
const blade = (angle: number, dmg: number, r = 0.95): Muzzle => ({
  x: -Math.sin(deg(angle)) * 1.6,
  z: -1.3,
  angle: deg(angle),
  dmg,
  kind: 'disc',
  speed: DISC.speed,
  life: 5,
  pierce: 99,
  r,
});

/** A tiny missile. It leaves to the side and then finds its own way. */
const bee = (angle: number, dmg: number, split = 0): Muzzle => ({
  x: -Math.sin(deg(angle)) * 1.1,
  z: -0.6,
  angle: deg(angle),
  dmg,
  kind: 'swarm',
  speed: 26,
  life: 2.1,
  pierce: 0,
  r: 0.4,
  split,
});

const slug = (dmg: number, r = 0.55): Muzzle => ({
  x: 0,
  z: -2,
  angle: 0,
  dmg,
  kind: 'slug',
  speed: 150,
  life: 0.6,
  pierce: 99,
  r,
});

/** One in the middle, the others mirrored. */
const spread = (make: (angle: number) => Muzzle, ...angles: number[]): Muzzle[] =>
  angles.flatMap((a) => (a === 0 ? [make(0)] : [make(-a), make(a)]));

/** The inner pellets sit close together, so every level also hits hard straight ahead. */
const fan = (dmg: number, ...angles: number[]): Muzzle[] => spread((a) => pellet(a, dmg), 0, ...angles);

/** Blades fly out for `out` seconds, slower and slower, and then back to the ship. */
export const DISC = { speed: 100, out: 0.72, back: 125 } as const;

export const PULSE: readonly GunLevel[] = [
  { interval: 0.115, rocket: 0, muzzles: [bolt(0, 11)] },
  { interval: 0.115, rocket: 0, muzzles: [bolt(-0.5, 8), bolt(0.5, 8)] },
  { interval: 0.112, rocket: 0.62, muzzles: [bolt(-0.55, 8.4), bolt(0.55, 8.4)] },
  {
    interval: 0.11,
    rocket: 0.58,
    muzzles: [bolt(-0.45, 8), bolt(0.45, 8), bolt(-1.15, 4.6, 1.6, -0.7), bolt(1.15, 4.6, -1.6, -0.7)],
  },
  {
    interval: 0.104,
    rocket: 0.5,
    muzzles: [
      bolt(0, 10, 0, -1.8, 1),
      bolt(-0.6, 7.6),
      bolt(0.6, 7.6),
      bolt(-1.25, 4.8, 2.4, -0.7),
      bolt(1.25, 4.8, -2.4, -0.7),
    ],
  },
  {
    interval: 0.1,
    rocket: 0.36,
    muzzles: [
      bolt(0, 11, 0, -1.8, 2),
      bolt(-0.65, 8.6, 0, -1.5, 1),
      bolt(0.65, 8.6, 0, -1.5, 1),
      bolt(-1.3, 6.4, 1.2, -0.9),
      bolt(1.3, 6.4, -1.2, -0.9),
      bolt(-1.9, 5, 5, -0.4),
      bolt(1.9, 5, -5, -0.4),
    ],
  },
];

export const SCATTER: readonly GunLevel[] = [
  { interval: 0.17, rocket: 0, muzzles: fan(7.2, 7) },
  { interval: 0.165, rocket: 0, muzzles: fan(8, 3, 11) },
  { interval: 0.158, rocket: 0, muzzles: fan(8.2, 3, 8, 15) },
  { interval: 0.15, rocket: 0, muzzles: fan(8.6, 3, 7.5, 13, 21) },
  { interval: 0.142, rocket: 0, muzzles: fan(8.8, 2.6, 6.5, 11.5, 18, 27) },
  { interval: 0.13, rocket: 0, muzzles: spread((a) => flame(a, 9.6), 0, 4, 8.5, 14, 21, 30, 41) },
];

export const LANCE: readonly LanceLevel[] = [
  { dps: 100, width: 0.34, pierce: 2 },
  { dps: 138, width: 0.42, pierce: 3 },
  { dps: 178, width: 0.5, pierce: 4 },
  { dps: 226, width: 0.6, pierce: 6 },
  { dps: 290, width: 0.74, pierce: 12 },
  { dps: 430, width: 2.7, pierce: 99, unstoppable: true },
];

export const DISCS: readonly GunLevel[] = [
  { interval: 0.5, rocket: 0, muzzles: [blade(0, 23)] },
  { interval: 0.5, rocket: 0, muzzles: spread((a) => blade(a, 16.5), 4) },
  { interval: 0.5, rocket: 0, muzzles: spread((a) => blade(a, 22), 4) },
  { interval: 0.48, rocket: 0, muzzles: spread((a) => blade(a, 18.5), 0, 6) },
  { interval: 0.46, rocket: 0, muzzles: spread((a) => blade(a, 17.5), 2.5, 7.5) },
  { interval: 0.46, rocket: 0, muzzles: spread((a) => blade(a, 19, 1.5), 0, 3.5, 8, 22) },
];

export const SWARM: readonly GunLevel[] = [
  { interval: 0.36, rocket: 0, muzzles: spread((a) => bee(a, 16), 38) },
  { interval: 0.36, rocket: 0, muzzles: spread((a) => bee(a, 16), 0, 45) },
  { interval: 0.36, rocket: 0, muzzles: spread((a) => bee(a, 16.5), 24, 62) },
  { interval: 0.36, rocket: 0, muzzles: spread((a) => bee(a, 17), 0, 34, 70) },
  { interval: 0.36, rocket: 0, muzzles: spread((a) => bee(a, 16), 0, 26, 52, 78) },
  { interval: 0.36, rocket: 0, muzzles: spread((a) => bee(a, 17, 3), 14, 42, 74) },
];

export const RAIL: readonly GunLevel[] = [
  { interval: 0.62, rocket: 0, muzzles: [slug(58)] },
  { interval: 0.62, rocket: 0, muzzles: [slug(84)] },
  { interval: 0.62, rocket: 0, muzzles: [slug(114, 0.6)] },
  { interval: 0.62, rocket: 0, muzzles: [slug(150, 0.65)] },
  { interval: 0.62, rocket: 0, muzzles: [slug(198, 0.75)] },
  { interval: 0.62, rocket: 0, muzzles: [{ ...slug(215, 1.3), trail: true }] },
];

/** The weapons that fire things. Lance and Arc work without. */
export const GUNS: Record<Exclude<WeaponId, 'lance' | 'arc'>, readonly GunLevel[]> = {
  pulse: PULSE,
  scatter: SCATTER,
  disc: DISCS,
  swarm: SWARM,
  rail: RAIL,
};

export const ARC: readonly ArcLevel[] = [
  { interval: 0.16, dmg: 14.5, jumps: 1 },
  { interval: 0.16, dmg: 20, jumps: 2 },
  { interval: 0.16, dmg: 26.5, jumps: 3 },
  { interval: 0.16, dmg: 34, jumps: 4 },
  { interval: 0.16, dmg: 45, jumps: 5 },
  { interval: 0.16, dmg: 60, jumps: 15 },
];

/** How far lightning reaches, how far it jumps, and what is left of it after a jump. */
export const LIGHTNING = { reach: 33, jump: 11, keeps: 0.8 } as const;
/** The same for its super form: it goes wherever it wants. */
export const THUNDERHEAD = { reach: 70, jump: 60, keeps: 0.96 } as const;

/** The path of a Comet. */
export const COMET = { dps: 100, life: 1.1, r: 1.7 } as const;
/** How long something burns after it was hit. */
export const BURN_TIME = 2.5;

export const MISSILE = {
  dmg: 30,
  speed: 44,
  /** Radians per second. */
  turn: 6.2,
  life: 2.6,
  r: 0.45,
  splash: 3,
  /** Seconds between launches, by the number of launchers. */
  interval: [1.15, 0.8, 0.52, 0.42, 0.35, 0.3],
  max: 3,
} as const;

/** The missiles of the Swarm, and the small ones they break into. */
export const BEE = { speed: 42, turn: 8.5, piece: 0.3 } as const;

export const DRONE = {
  dmg: 6.5,
  interval: 0.2,
  time: 26,
  max: 2,
  offsetX: 2.9,
  offsetZ: 1.1,
} as const;

/** Extra guns on the wings, by rank. */
export const WINGS: readonly (GunLevel | null)[] = [
  null,
  { interval: 0.15, rocket: 0, muzzles: [bolt(-2.3, 5.2, 0, -0.2), bolt(2.3, 5.2, 0, -0.2)] },
  {
    interval: 0.15,
    rocket: 0,
    muzzles: [bolt(-1.9, 4.9, 0, -0.3), bolt(1.9, 4.9, 0, -0.3), bolt(-2.8, 4.9, 3, 0.1), bolt(2.8, 4.9, -3, 0.1)],
  },
  {
    interval: 0.12,
    rocket: 0,
    muzzles: [
      { ...bolt(-1.9, 6.8, 0, -0.3), r: 0.44 },
      { ...bolt(1.9, 6.8, 0, -0.3), r: 0.44 },
      { ...bolt(-2.8, 6.8, 3, 0.1), r: 0.44 },
      { ...bolt(2.8, 6.8, -3, 0.1), r: 0.44 },
    ],
  },
];

export const WINGMAN = {
  dmg: 8,
  interval: 0.22,
  reach: 46,
  /** They only look ahead, not behind. */
  turn: 1.15,
  count: [0, 1, 2, 4],
  spots: [
    [4.6, 1.7],
    [-4.6, 1.7],
    [6.4, 3],
    [-6.4, 3],
  ],
} as const;

/** Damage per second of the fire that Fire shots start, by rank. */
export const BURN: readonly number[] = [0, 14, 28, 46];

/** Measured damage per second of each weapon level against one large target. */
const WEAPON_DPS: Record<WeaponId, readonly number[]> = {
  pulse: [95, 139, 207, 288, 403, 607],
  scatter: [127, 144, 261, 287, 314, 405],
  lance: [100, 138, 178, 226, 290, 430],
  arc: [89, 123, 163, 210, 278, 370],
  disc: [92, 135, 180, 234, 309, 418],
  swarm: [88, 131, 182, 235, 309, 541],
  rail: [97, 140, 190, 250, 330, 513],
};
const MISSILE_DPS: readonly number[] = [0, 37, 52, 88, 108, 128, 148];
const WINGS_DPS: readonly number[] = [0, 69, 131, 227];
const FOCUS_GAIN: readonly number[] = [1, 1.48, 1.82, 2.2];
const STORM_DPS: readonly number[] = [0, 14, 24, 44];

/** Rough strength of a build, used to size boss health. */
export const estimateDps = (p: {
  weapon: WeaponId;
  level: number;
  missiles: number;
  drones: number;
  powers: Partial<Record<PowerId, number>>;
  stats: { damage: number; fireRate: number; missileDamage: number };
}): number => {
  const rank = (id: PowerId): number => p.powers[id] ?? 0;
  const { damage, fireRate, missileDamage } = p.stats;
  const guns = WEAPON_DPS[p.weapon][p.level - 1]! + WINGS_DPS[rank('wings')]!;
  const drones = p.drones * 32 + WINGMAN.count[rank('wingmen') as 0]! * 36;
  const focus = FOCUS_GAIN[rank('focus')]!;
  return (
    (guns + drones) * damage * fireRate * focus +
    MISSILE_DPS[p.missiles + rank('rack')]! * missileDamage * focus +
    BURN[rank('burn')]! * damage +
    STORM_DPS[rank('storm')]! * damage
  );
};

export const NOVA = { dmg: 130, speed: 78, maxR: 74 } as const;

/** `slow` is the speed of the enemy side while it runs. */
export const OVERDRIVE = { fireRate: 1.75, slow: 0.38 } as const;
