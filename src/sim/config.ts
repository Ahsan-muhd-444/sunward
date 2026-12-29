import { clamp01 } from '@/core/math';
import type { BossId, EnemyId } from './types';

/** Length of one simulation step in seconds. The renderer draws between steps. */
export const STEP = 1 / 120;

export const ARENA = {
  /** The ship can move this far left and right. */
  halfW: 19,
  minZ: -24,
  maxZ: 6,
  /** Things that fly in from the front start here, beyond the top edge of the view. */
  spawnZ: -64,
  /** Things that pass this line are gone. */
  cullZ: 19,
  cullX: 46,
  cullTop: -92,
} as const;

/** An object can be hit when it is this close to the fight plane. */
export const HIT_HEIGHT = 1.4;

export const LIMITS = {
  friendlyShots: 640,
  hostileShots: 1100,
  enemies: 96,
  rocks: 90,
  pickups: 160,
  beams: 24,
  fires: 40,
} as const;

export const CHAIN = {
  /** Kills needed for each extra step of the multiplier. */
  killsPerStep: 7,
  maxMultiplier: 8,
  /** Seconds without a kill before the multiplier starts to drop. */
  holdTime: 3.4,
  dropTime: 0.9,
} as const;

export const SCORE_FOR_LIFE = [60_000, 180_000, 400_000, 800_000] as const;

export const GRAZE_DISTANCE = 1.35;

/** The boss models are drawn at their natural size and scaled up here, together with their hit circles. */
export const BOSS_SIZE: Record<BossId, number> = {
  harrow: 1.34,
  leviathan: 1.32,
  anvil: 1.16,
  twins: 1.6,
  eclipse: 1.24,
  loom: 1.2,
  pharos: 1.25,
  matriarch: 1.3,
  echo: 1,
  nyx: 1.5,
};

/** The two walls of glass stand here, just inside of what one can see. */
export const GLASS_X = 20.6;

/** The same for normal enemies. The small ones grow the most, because they have to stand out as well. */
export const ENEMY_SIZE: Record<EnemyId, number> = {
  mite: 1.35,
  dart: 1.3,
  hornet: 1.2,
  weaver: 1.2,
  sower: 1.15,
  needle: 1.2,
  bulwark: 1.12,
  brood: 1.08,
  hound: 1.2,
  lash: 1.2,
  prism: 1.15,
  hydra: 1.12,
  pod: 1.15,
  mine: 1.15,
};

/**
 * Far away, ships and rocks are drawn up to a fifth larger, so that one can tell early what is coming.
 * The player's shots hit what one sees.
 */
export const farSize = (z: number): number => 1 + 0.2 * clamp01((-10 - z) / 24);

export const INTRO_TIME = 3.2;
/** The same for somebody who tries again. */
export const RETRY_TIME = 1.2;
/** A boss that has been seen before does not take its time. */
export const RETRY_BOSS_TIME = 2.2;
/** Seconds in which a name card can be read. */
export const MEETING_TIME = 2.8;
/** From here on everybody can see an enemy. */
export const IN_VIEW = { x: 20, y: 3, z: -48 };
export const BOSS_INTRO_TIME = 4.6;
export const OUTRO_TIME = 6.4;
export const RESPAWN_TIME = 1.7;
