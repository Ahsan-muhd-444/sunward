import type { DifficultyId, EnemyId, RockSize } from '@/sim/types';

/**
 * How much enemy fire takes from a ship. A new Kestrel has 160 points, 60 shield and 100 hull. The fifth light shot,
 * the fourth normal one, the third heavy one or the second beam is its last.
 */
export const FIRE = { light: 36, shot: 42, heavy: 60, beam: 90 } as const;

export interface EnemyDef {
  id: EnemyId;
  name: string;
  hp: number;
  r: number;
  score: number;
  /** Salvage pieces it leaves behind. */
  salvage: number;
  /** Damage to the player on touch. */
  contact: number;
  /** Chance to drop a pickup. */
  drop: number;
  /** How much of the endless mode budget it costs. */
  threat: number;
  shield: number;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  mite: {
    id: 'mite',
    name: 'Mite',
    hp: 18,
    r: 0.95,
    score: 50,
    salvage: 1,
    contact: 48,
    drop: 0.02,
    threat: 1,
    shield: 0,
  },
  dart: {
    id: 'dart',
    name: 'Dart',
    hp: 58,
    r: 1,
    score: 90,
    salvage: 1,
    contact: 67,
    drop: 0.05,
    threat: 2.2,
    shield: 0,
  },
  hornet: {
    id: 'hornet',
    name: 'Hornet',
    hp: 170,
    r: 1.5,
    score: 180,
    salvage: 3,
    contact: 70,
    drop: 0.15,
    threat: 4,
    shield: 0,
  },
  weaver: {
    id: 'weaver',
    name: 'Weaver',
    hp: 165,
    r: 1.4,
    score: 150,
    salvage: 2,
    contact: 65,
    drop: 0.12,
    threat: 3.4,
    shield: 0,
  },
  sower: {
    id: 'sower',
    name: 'Sower',
    hp: 210,
    r: 1.9,
    score: 260,
    salvage: 4,
    contact: 79,
    drop: 0.3,
    threat: 5,
    shield: 0,
  },
  needle: {
    id: 'needle',
    name: 'Needle',
    hp: 225,
    r: 1.5,
    score: 240,
    salvage: 4,
    contact: 70,
    drop: 0.2,
    threat: 5,
    shield: 0,
  },
  bulwark: {
    id: 'bulwark',
    name: 'Bulwark',
    hp: 260,
    r: 2.2,
    score: 420,
    salvage: 6,
    contact: 94,
    drop: 0.45,
    threat: 8,
    shield: 210,
  },
  brood: {
    id: 'brood',
    name: 'Brood',
    hp: 1500,
    r: 3.6,
    score: 1500,
    salvage: 22,
    contact: 132,
    drop: 1,
    threat: 24,
    shield: 0,
  },
  hound: {
    id: 'hound',
    name: 'Hound',
    hp: 270,
    r: 1.6,
    score: 280,
    salvage: 4,
    contact: 74,
    drop: 0.2,
    threat: 6,
    shield: 0,
  },
  lash: {
    id: 'lash',
    name: 'Lash',
    hp: 190,
    r: 1.4,
    score: 210,
    salvage: 3,
    contact: 70,
    drop: 0.14,
    threat: 3.5,
    shield: 0,
  },
  prism: {
    id: 'prism',
    name: 'Prism',
    hp: 420,
    r: 1.9,
    score: 380,
    salvage: 5,
    contact: 79,
    drop: 0.3,
    threat: 8,
    shield: 0,
  },
  hydra: {
    id: 'hydra',
    name: 'Hydra',
    hp: 420,
    r: 2.4,
    score: 640,
    salvage: 9,
    contact: 101,
    drop: 0.5,
    threat: 12,
    shield: 0,
  },
  pod: {
    id: 'pod',
    name: 'Pod',
    hp: 330,
    r: 1.7,
    score: 300,
    salvage: 4,
    contact: 79,
    drop: 0.2,
    threat: 6,
    shield: 0,
  },
  mine: {
    id: 'mine',
    name: 'Mine',
    hp: 20,
    r: 0.9,
    score: 25,
    salvage: 0,
    contact: 70,
    drop: 0,
    threat: 0.5,
    shield: 0,
  },
};

export interface RockDef {
  r: number;
  hp: number;
  score: number;
  /** Bigger rocks hurt more, like in the original game. */
  contact: number;
  salvage: number;
  pieces: { size: RockSize; count: number } | null;
}

export const ROCKS: readonly RockDef[] = [
  { r: 0.72, hp: 13, score: 20, contact: 42, salvage: 0, pieces: null },
  { r: 1.4, hp: 40, score: 45, contact: 62, salvage: 1, pieces: { size: 0, count: 2 } },
  { r: 2.5, hp: 115, score: 110, contact: 90, salvage: 2, pieces: { size: 1, count: 2 } },
  { r: 4, hp: 300, score: 260, contact: 135, salvage: 4, pieces: { size: 2, count: 2 } },
];

/**
 * Three modes with the same story and the same ending. They differ in how much one has to do at the same time and how
 * well, never in whether an attack can be seen coming.
 */
export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  text: string;
  hp: number;
  damage: number;
  shotSpeed: number;
  /** How often the enemy attacks. */
  fireRate: number;
  rocks: number;
  /** Size of the groups. */
  crowd: number;
  /** So many ships may attack at the same time in the first sector. The others have to wait for their turn. */
  attackers: number;
  /** How much of what makes the later sectors harder counts in this mode. */
  climb: number;
  /** How long a warning stays before the attack comes. */
  warn: number;
  /** A shot is on its way for at least so many seconds. Nobody fires from closer than that. */
  flight: number;
  /** Seconds in which nothing can hurt the ship after a hit. */
  mercy: number;
  /** Enemies learn their bigger volleys this many sectors earlier. */
  early: number;
  /** So often in one flight a Nova that is still on board saves the ship when it would be lost. */
  lifelines: number;
  /** Where a lost flight goes on: 1 to 3 is after a gate, 4 right before the boss. */
  saves: readonly number[];
  /** Every lost try sends one more ship along, up to this many. */
  reserves: number;
  drops: number;
  score: number;
  salvage: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  easy: {
    id: 'easy',
    name: 'Easy',
    text: 'Fewer attackers, longer warnings, softer hits.',
    hp: 0.8,
    damage: 0.75,
    shotSpeed: 0.76,
    fireRate: 0.72,
    rocks: 0.65,
    crowd: 0.7,
    attackers: 2,
    climb: 0.95,
    early: -2,
    warn: 1.4,
    flight: 1.3,
    mercy: 2.2,
    lifelines: Infinity,
    saves: [1, 2, 3, 4],
    reserves: 3,
    drops: 1.4,
    score: 0.7,
    salvage: 0.9,
  },
  medium: {
    id: 'medium',
    name: 'Medium',
    text: 'Starts friendly. The last levels will beat you a few times.',
    hp: 1,
    damage: 1,
    shotSpeed: 1,
    fireRate: 1,
    rocks: 1,
    crowd: 1,
    attackers: 3,
    climb: 1,
    early: 0,
    warn: 1,
    flight: 1,
    mercy: 1.6,
    lifelines: 1,
    saves: [2, 4],
    reserves: 3,
    drops: 1,
    score: 1,
    salvage: 1,
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    text: 'Fast and crowded, and no Nova saves you here.',
    hp: 1.15,
    damage: 1.28,
    shotSpeed: 1.15,
    fireRate: 1.25,
    rocks: 1.25,
    crowd: 1.3,
    attackers: 6,
    climb: 0.8,
    early: 1,
    warn: 0.8,
    flight: 0.7,
    mercy: 1,
    lifelines: 0,
    saves: [4],
    reserves: 0,
    drops: 0.85,
    score: 1.6,
    salvage: 1.3,
  },
};

export const DIFFICULTY_ORDER: readonly DifficultyId[] = ['easy', 'medium', 'hard'];
