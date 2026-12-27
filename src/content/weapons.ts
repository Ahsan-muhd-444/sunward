import type { FriendlyShot, WeaponId } from '@/sim/types';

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
};

export const WEAPON_ORDER: readonly WeaponId[] = ['pulse', 'scatter', 'lance'];
export const MAX_LEVEL = 5;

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

/** Mirrored pellets. The inner ones sit close together, so every level also hits hard straight ahead. */
const fan = (dmg: number, ...angles: number[]): Muzzle[] => [
  pellet(0, dmg),
  ...angles.flatMap((a) => [pellet(-a, dmg), pellet(a, dmg)]),
];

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
];

export const SCATTER: readonly GunLevel[] = [
  { interval: 0.17, rocket: 0, muzzles: fan(7.2, 7) },
  { interval: 0.165, rocket: 0, muzzles: fan(8, 3, 11) },
  { interval: 0.158, rocket: 0, muzzles: fan(8.2, 3, 8, 15) },
  { interval: 0.15, rocket: 0, muzzles: fan(8.6, 3, 7.5, 13, 21) },
  { interval: 0.142, rocket: 0, muzzles: fan(8.8, 2.6, 6.5, 11.5, 18, 27) },
];

export const LANCE: readonly LanceLevel[] = [
  { dps: 100, width: 0.34, pierce: 2 },
  { dps: 138, width: 0.42, pierce: 3 },
  { dps: 178, width: 0.5, pierce: 4 },
  { dps: 226, width: 0.6, pierce: 6 },
  { dps: 290, width: 0.74, pierce: 12 },
];

export const MISSILE = {
  dmg: 30,
  speed: 44,
  /** Radians per second. */
  turn: 6.2,
  life: 2.6,
  r: 0.45,
  splash: 3,
  /** Seconds between launches, by rack level 1..3. */
  interval: [1.15, 0.8, 0.52],
  max: 3,
} as const;

export const DRONE = {
  dmg: 6.5,
  interval: 0.2,
  time: 26,
  max: 2,
  offsetX: 2.9,
  offsetZ: 1.1,
} as const;

/** Measured damage per second of each weapon level against one large target. */
const WEAPON_DPS: Record<WeaponId, readonly number[]> = {
  pulse: [95, 139, 209, 289, 401],
  scatter: [127, 145, 261, 288, 315],
  lance: [100, 138, 178, 226, 290],
};
const MISSILE_DPS = [0, 37, 52, 88] as const;

/** Rough strength of a build, used to size boss health. */
export const estimateDps = (p: {
  weapon: WeaponId;
  level: number;
  missiles: number;
  drones: number;
  stats: { damage: number; fireRate: number; missileDamage: number };
}): number =>
  WEAPON_DPS[p.weapon][p.level - 1]! * p.stats.damage * p.stats.fireRate +
  MISSILE_DPS[p.missiles]! * p.stats.missileDamage +
  p.drones * 32 * p.stats.damage;

export const NOVA = { dmg: 130, speed: 78, maxR: 74 } as const;

/** `slow` is the speed of the enemy side while it runs. */
export const OVERDRIVE = { fireRate: 1.75, slow: 0.38 } as const;
