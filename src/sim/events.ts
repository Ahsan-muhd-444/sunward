import type {
  BossId,
  Card,
  EnemyId,
  FriendlyShot,
  HostileShot,
  LessonId,
  PickupId,
  RockSize,
  SunId,
  ThreatId,
  WeaponId,
} from './types';

/** What a shot ran into. Decides the sparks and the sound. */
export type Surface = 'hull' | 'rock' | 'shield' | 'armor';

/** Lines spoken over the radio. The text lives in content/story.ts. */
export type RadioLine = string;

/**
 * Everything the simulation tells the outside world.
 * Graphics, sound, HUD and achievements all listen to these and never change the simulation.
 */
export type SimEvent =
  | { t: 'fire'; weapon: WeaponId; level: number; x: number; z: number }
  /** Lightning along these points: x and z of the first, then of the next one. */
  | { t: 'arc'; points: number[]; power: number }
  | { t: 'launch'; x: number; z: number }
  | { t: 'droneFire'; x: number; z: number }
  | { t: 'enemyFire'; kind: HostileShot; x: number; z: number; size: number }
  | { t: 'hit'; surface: Surface; shot: FriendlyShot | 'lance' | 'arc'; x: number; y: number; z: number }
  | { t: 'splash'; x: number; z: number; r: number }
  | {
      t: 'kill';
      enemy: EnemyId;
      elite: boolean;
      x: number;
      z: number;
      vx: number;
      vz: number;
      r: number;
      score: number;
      mult: number;
    }
  | { t: 'shieldBreak'; x: number; z: number; r: number }
  | { t: 'rockBreak'; size: RockSize; x: number; z: number; vx: number; vz: number; rich: boolean; score: number }
  | { t: 'mineBlast'; x: number; z: number }
  | { t: 'dartRush'; x: number; z: number }
  | { t: 'beamWarn'; x: number; z: number }
  | { t: 'beamFire'; x: number; z: number; width: number }
  | { t: 'pickup'; kind: PickupId; x: number; z: number; value: number; weapon: WeaponId }
  | { t: 'lesson'; id: LessonId }
  /** The player has done what the lesson asked for. `alone` is false when time ran out. */
  | { t: 'lessonDone'; id: LessonId; alone: boolean }
  /** Somebody the player has never met. */
  | { t: 'meet'; id: ThreatId }
  /** From here a lost flight can go on. */
  | { t: 'checkpoint'; stage: number }
  /** Three gates come in. */
  | { t: 'gates' }
  /** One of them has been taken. */
  | { t: 'power'; card: Card; x: number; z: number }
  | { t: 'graze'; x: number; z: number }
  | { t: 'shieldHit'; x: number; z: number; dirX: number; dirZ: number; amount: number }
  | { t: 'shieldDown' }
  | { t: 'shieldFull' }
  | { t: 'hullHit'; x: number; z: number; amount: number; left: number }
  | { t: 'playerDeath'; x: number; z: number; livesLeft: number }
  | { t: 'respawn' }
  | { t: 'dash'; x: number; z: number; dirX: number; dirZ: number }
  | { t: 'nova'; sun: SunId; x: number; z: number }
  /** A moon has swallowed a shot. */
  | { t: 'eaten'; x: number; z: number }
  | { t: 'mirror'; x: number; z: number; r: number }
  /** Two walls of glass stand left and right of the arena from now on. */
  | { t: 'glassUp' }
  /** A shot comes back from one of them. */
  | { t: 'glassHit'; x: number; z: number }
  | { t: 'rebirth'; x: number; z: number }
  /** A Nova has saved the ship. `left` are still on board. */
  | { t: 'lifeline'; x: number; z: number; left: number }
  | { t: 'reflex' }
  | { t: 'overdrive'; on: boolean }
  | { t: 'overdriveReady' }
  | { t: 'multiplier'; value: number; up: boolean }
  | { t: 'extraLife' }
  | { t: 'wave'; index: number; total: number }
  | { t: 'radio'; line: RadioLine }
  | { t: 'bossWarning'; boss: BossId }
  | { t: 'bossStart'; boss: BossId }
  | { t: 'bossPhase'; boss: BossId; phase: number }
  | { t: 'bossPartDown'; boss: BossId; key: string; x: number; z: number; r: number }
  | { t: 'bossDown'; boss: BossId; x: number; z: number; score: number }
  | { t: 'bossBlast'; x: number; z: number; size: number }
  | { t: 'bossGone'; boss: BossId; x: number; z: number }
  | { t: 'sectorClear' }
  | { t: 'gameOver' };
