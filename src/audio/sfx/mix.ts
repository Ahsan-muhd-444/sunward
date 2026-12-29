import type { SfxId } from './recipes';

export interface Mix {
  gain: number;
  /** How much of it goes to the room. */
  room: number;
  /** Shortest time in seconds between two of them. */
  gap: number;
  /** How many may sound at the same time. */
  max: number;
  /** Random change of pitch, 0.05 is about half a semitone up or down. */
  loose: number;
}

const mix = (gain: number, room = 0.1, gap = 0.03, max = 4, loose = 0.04): Mix => ({ gain, room, gap, max, loose });

/** Loudness and place of every sound. The player's own shots stay quiet, danger is loud. */
export const MIX: Record<SfxId, Mix> = {
  pulse: mix(0.15, 0.05, 0.045, 4),
  scatter: mix(0.15, 0.08, 0.08, 3),
  zap: mix(0.15, 0.1, 0.07, 3, 0.06),
  blade: mix(0.16, 0.1, 0.09, 3),
  swarm: mix(0.14, 0.08, 0.07, 3, 0.07),
  rail: mix(0.34, 0.16, 0.12, 2, 0.03),
  launch: mix(0.17, 0.12, 0.06, 4),
  drone: mix(0.055, 0.03, 0.06, 3),
  nova: mix(0.85, 0.35, 0.5, 1, 0),
  hole: mix(0.85, 0.35, 0.5, 1, 0),
  sunray: mix(0.7, 0.3, 0.5, 1, 0),
  stasis: mix(0.75, 0.4, 0.5, 1, 0),
  dash: mix(0.34, 0.12, 0.1, 2),
  overdriveOn: mix(0.62, 0.3, 0.5, 1, 0),
  overdriveOff: mix(0.34, 0.2, 0.5, 1, 0),
  enemyShot: mix(0.13, 0.1, 0.05, 4, 0.06),
  enemyShotBig: mix(0.24, 0.16, 0.07, 3, 0.05),
  dart: mix(0.26, 0.16, 0.12, 3, 0.08),
  beamWarn: mix(0.34, 0.2, 0.12, 2, 0.02),
  beamFire: mix(0.46, 0.24, 0.12, 2, 0.03),
  hitHull: mix(0.11, 0.04, 0.035, 4, 0.08),
  hitArmor: mix(0.12, 0.1, 0.05, 3, 0.07),
  hitShield: mix(0.14, 0.1, 0.05, 3, 0.07),
  hitRock: mix(0.13, 0.05, 0.045, 3, 0.09),
  shieldBreak: mix(0.32, 0.25, 0.08, 2),
  killSmall: mix(0.34, 0.16, 0.035, 5, 0.09),
  killMedium: mix(0.46, 0.2, 0.05, 3, 0.07),
  killBig: mix(0.62, 0.26, 0.08, 2, 0.05),
  bossBlast: mix(0.6, 0.3, 0.07, 4, 0.08),
  bossGone: mix(0.95, 0.4, 1, 1, 0),
  rockBreak: mix(0.36, 0.14, 0.05, 3, 0.1),
  mineBlast: mix(0.5, 0.24, 0.07, 3, 0.06),
  shieldHit: mix(0.5, 0.16, 0.06, 2),
  shieldDown: mix(0.5, 0.2, 0.4, 1, 0),
  shieldFull: mix(0.2, 0.2, 0.8, 1, 0),
  hullHit: mix(0.72, 0.2, 0.08, 2),
  playerDeath: mix(0.9, 0.35, 0.5, 1, 0),
  respawn: mix(0.42, 0.25, 0.5, 1, 0),
  graze: mix(0.14, 0.08, 0.07, 2, 0.08),
  alarm: mix(0.17, 0.05, 0.5, 1, 0),
  ping: mix(0.2, 0.14, 0.028, 6, 0),
  chime: mix(0.26, 0.24, 0.05, 4, 0),
  powerUp: mix(0.36, 0.2, 0.06, 2, 0),
  gates: mix(0.42, 0.35, 0.5, 1, 0),
  power: mix(0.5, 0.3, 0.3, 1, 0),
  fusion: mix(0.72, 0.4, 0.5, 1, 0),
  gulp: mix(0.16, 0.08, 0.06, 2, 0.08),
  mirror: mix(0.34, 0.25, 0.12, 2, 0.02),
  glassUp: mix(0.42, 0.4, 0.5, 1, 0),
  clink: mix(0.1, 0.22, 0.06, 3, 0.1),
  rebirth: mix(0.8, 0.3, 0.5, 1, 0),
  reflex: mix(0.3, 0.2, 0.3, 1, 0),
  multiplierLost: mix(0.18, 0.12, 0.4, 1, 0),
  extraLife: mix(0.4, 0.25, 0.4, 1, 0),
  ready: mix(0.32, 0.25, 0.4, 1, 0),
  achievement: mix(0.38, 0.3, 0.4, 1, 0),
  wave: mix(0.34, 0.3, 0.4, 1, 0),
  meet: mix(0.4, 0.25, 0.5, 1, 0),
  radio: mix(0.13, 0.02, 0.3, 1, 0),
  siren: mix(0.55, 0.3, 1, 1, 0),
  bossPhase: mix(0.5, 0.35, 0.5, 1, 0),
  warp: mix(0.5, 0.25, 0.5, 1, 0),
  hover: mix(0.1, 0, 0.03, 2, 0),
  click: mix(0.24, 0.05, 0.03, 2, 0),
  back: mix(0.24, 0.05, 0.03, 2, 0),
  start: mix(0.6, 0.35, 0.3, 1, 0),
  buy: mix(0.4, 0.2, 0.1, 2, 0),
  error: mix(0.26, 0.04, 0.1, 1, 0),
  tick: mix(0.12, 0, 0.02, 3, 0),
  stamp: mix(0.55, 0.3, 0.2, 1, 0),
  shutter: mix(0.4, 0.04, 0.1, 1, 0),
};
