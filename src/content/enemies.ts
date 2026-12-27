import type { DifficultyId, EnemyId, RockSize } from '@/sim/types';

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
    hp: 17,
    r: 0.95,
    score: 50,
    salvage: 1,
    contact: 20,
    drop: 0.02,
    threat: 1,
    shield: 0,
  },
  dart: {
    id: 'dart',
    name: 'Dart',
    hp: 32,
    r: 1,
    score: 90,
    salvage: 1,
    contact: 32,
    drop: 0.05,
    threat: 2.2,
    shield: 0,
  },
  hornet: {
    id: 'hornet',
    name: 'Hornet',
    hp: 92,
    r: 1.5,
    score: 180,
    salvage: 3,
    contact: 34,
    drop: 0.15,
    threat: 4,
    shield: 0,
  },
  weaver: {
    id: 'weaver',
    name: 'Weaver',
    hp: 74,
    r: 1.4,
    score: 150,
    salvage: 2,
    contact: 30,
    drop: 0.12,
    threat: 3.4,
    shield: 0,
  },
  sower: {
    id: 'sower',
    name: 'Sower',
    hp: 150,
    r: 1.9,
    score: 260,
    salvage: 4,
    contact: 38,
    drop: 0.3,
    threat: 5,
    shield: 0,
  },
  needle: {
    id: 'needle',
    name: 'Needle',
    hp: 105,
    r: 1.5,
    score: 240,
    salvage: 4,
    contact: 34,
    drop: 0.2,
    threat: 5,
    shield: 0,
  },
  bulwark: {
    id: 'bulwark',
    name: 'Bulwark',
    hp: 210,
    r: 2.2,
    score: 420,
    salvage: 6,
    contact: 44,
    drop: 0.45,
    threat: 8,
    shield: 170,
  },
  brood: {
    id: 'brood',
    name: 'Brood',
    hp: 1050,
    r: 3.6,
    score: 1500,
    salvage: 22,
    contact: 60,
    drop: 1,
    threat: 24,
    shield: 0,
  },
  mine: {
    id: 'mine',
    name: 'Mine',
    hp: 20,
    r: 0.9,
    score: 25,
    salvage: 0,
    contact: 34,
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
  { r: 0.72, hp: 13, score: 20, contact: 12, salvage: 0, pieces: null },
  { r: 1.4, hp: 40, score: 45, contact: 24, salvage: 1, pieces: { size: 0, count: 2 } },
  { r: 2.5, hp: 115, score: 110, contact: 40, salvage: 2, pieces: { size: 1, count: 2 } },
  { r: 4, hp: 300, score: 260, contact: 62, salvage: 4, pieces: { size: 2, count: 2 } },
];

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  text: string;
  hp: number;
  damage: number;
  shotSpeed: number;
  fireRate: number;
  rocks: number;
  drops: number;
  score: number;
  salvage: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  cadet: {
    id: 'cadet',
    name: 'Cadet',
    text: 'Fewer shots, softer hits. For your first flight.',
    hp: 0.8,
    damage: 0.6,
    shotSpeed: 0.84,
    fireRate: 0.72,
    rocks: 0.8,
    drops: 1.35,
    score: 0.8,
    salvage: 0.9,
  },
  pilot: {
    id: 'pilot',
    name: 'Pilot',
    text: 'The way the game is meant to be played.',
    hp: 1,
    damage: 1,
    shotSpeed: 1,
    fireRate: 1,
    rocks: 1,
    drops: 1,
    score: 1,
    salvage: 1,
  },
  ace: {
    id: 'ace',
    name: 'Ace',
    text: 'Faster shots and tougher ships. You need the dash.',
    hp: 1.2,
    damage: 1.3,
    shotSpeed: 1.14,
    fireRate: 1.22,
    rocks: 1.15,
    drops: 0.9,
    score: 1.4,
    salvage: 1.25,
  },
  eclipse: {
    id: 'eclipse',
    name: 'Eclipse',
    text: 'No mercy. Unlocked by finishing the campaign.',
    hp: 1.45,
    damage: 1.7,
    shotSpeed: 1.28,
    fireRate: 1.45,
    rocks: 1.3,
    drops: 0.8,
    score: 2,
    salvage: 1.6,
  },
};

export const DIFFICULTY_ORDER: readonly DifficultyId[] = ['cadet', 'pilot', 'ace', 'eclipse'];
