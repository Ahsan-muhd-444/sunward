/**
 * Shared types for the simulation.
 *
 * World axes: x is right, z points towards the player (the ship flies towards -z) and y is up.
 * Fights happen on the y = 0 plane. `y` is only used when something flies in from above or below,
 * and it cannot be hit until it is close to the plane.
 *
 * Headings: 0 looks along -z, positive turns to the left (same as three.js rotation.y).
 */

export type WeaponId = 'pulse' | 'scatter' | 'lance';
export type ShipId = 'kestrel' | 'mistral' | 'bastion';
export type DifficultyId = 'cadet' | 'pilot' | 'ace' | 'eclipse';
export type SectorId = 'rime' | 'tempest' | 'foundry' | 'cinder' | 'corona';
export type BossId = 'harrow' | 'leviathan' | 'anvil' | 'twins' | 'eclipse';
export type EnemyId = 'mite' | 'dart' | 'hornet' | 'weaver' | 'sower' | 'needle' | 'bulwark' | 'brood' | 'mine';
export type PickupId = 'power' | 'weapon' | 'shield' | 'repair' | 'missile' | 'drone' | 'nova' | 'life' | 'salvage';
export type FriendlyShot = 'bolt' | 'pellet' | 'missile' | 'drone';
export type HostileShot = 'orb' | 'needle' | 'heavy' | 'shard';
export type RockSize = 0 | 1 | 2 | 3;
export type GameMode = 'sector' | 'endless' | 'demo';

/** Position now and one step ago, so the renderer can draw in between. */
export interface Mover {
  id: number;
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vz: number;
  r: number;
  age: number;
}

export interface Shot extends Mover {
  kind: FriendlyShot | HostileShot;
  dmg: number;
  life: number;
  /** How many more targets it may pass through. */
  pierce: number;
  /** Id of the last target hit, so a piercing shot does not hit it twice. */
  lastHit: number;
  heading: number;
  pheading: number;
  target: number;
  grazed: boolean;
}

export interface Enemy extends Mover {
  kind: EnemyId;
  elite: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  shieldMax: number;
  shieldDown: number;
  heading: number;
  pheading: number;
  bank: number;
  pbank: number;
  /** 1 right after a hit, fades to 0. */
  flash: number;
  /** 0..1 glow that warns about an attack. */
  charge: number;
  path: FlightPath | null;
  dist: number;
  speed: number;
  mirror: 1 | -1;
  offX: number;
  offZ: number;
  sx: number;
  sy: number;
  sz: number;
  hx: number;
  hz: number;
  state: number;
  timer: number;
  fireT: number;
  burst: number;
  a: number;
  b: number;
  dead: boolean;
}

export interface Rock extends Mover {
  size: RockSize;
  hp: number;
  maxHp: number;
  flash: number;
  /** Which of the prepared rock shapes to draw. */
  variant: number;
  spin: number;
  axisX: number;
  axisY: number;
  axisZ: number;
  angle: number;
  pangle: number;
  /** Carries salvage crystals and always drops a pickup. */
  rich: boolean;
}

export interface Pickup extends Mover {
  kind: PickupId;
  /** Current face of a cycling weapon crate. */
  variant: WeaponId;
  value: number;
  life: number;
  pulled: boolean;
}

export interface Beam extends Mover {
  heading: number;
  pheading: number;
  len: number;
  width: number;
  /** Seconds of harmless warning line before it burns. */
  warm: number;
  live: number;
  dmg: number;
  /** Keeps the beam attached to whatever fired it. Returns false when the owner is gone. */
  follow: ((beam: Beam) => boolean) | null;
}

export type PartState = 'open' | 'armored' | 'dead' | 'hidden';

export interface BossPart {
  id: number;
  key: string;
  ox: number;
  oz: number;
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  r: number;
  hp: number;
  maxHp: number;
  state: PartState;
  /** The boss dies when every vital part is dead. */
  vital: boolean;
  flash: number;
  angle: number;
  pangle: number;
  charge: number;
}

export interface Boss extends Mover {
  kind: BossId;
  heading: number;
  pheading: number;
  bank: number;
  pbank: number;
  parts: BossPart[];
  hp: number;
  maxHp: number;
  phase: number;
  state: 'intro' | 'fight' | 'dying' | 'gone';
  stateT: number;
  /** Free animation values for the boss code and its 3D model, for example how far the core is open. */
  open: number;
  popen: number;
  spin: number;
  pspin: number;
  rage: number;
  vars: Record<string, number>;
}

export interface FlightPath {
  /** x, y, z triplets, evenly spaced along the curve. */
  points: Float32Array;
  length: number;
  count: number;
}

export interface PlayerStats {
  ship: ShipId;
  weapon: WeaponId;
  startLevel: number;
  startMissiles: number;
  lives: number;
  hull: number;
  shield: number;
  shieldRegen: number;
  shieldDelay: number;
  speed: number;
  accel: number;
  hitR: number;
  bodyR: number;
  damage: number;
  fireRate: number;
  missileDamage: number;
  magnet: number;
  novaMax: number;
  novaStart: number;
  novaDamage: number;
  overdriveTime: number;
  overdriveGain: number;
  dashCooldown: number;
}

export interface Lance {
  active: boolean;
  len: number;
  width: number;
  /** World position of the first thing it hits, used for sparks. */
  hitZ: number;
  hitting: boolean;
}

export interface Player extends Mover {
  stats: PlayerStats;
  alive: boolean;
  bank: number;
  pbank: number;
  pitch: number;
  ppitch: number;
  shield: number;
  hull: number;
  lives: number;
  sinceHit: number;
  invuln: number;
  dashT: number;
  dashCd: number;
  dashX: number;
  dashZ: number;
  dashSpin: number;
  weapon: WeaponId;
  level: number;
  missiles: number;
  drones: number;
  /** Seconds each wing drone has left. */
  droneT: number;
  droneFireT: number;
  nova: number;
  overdrive: number;
  overdriveT: number;
  fireT: number;
  missileT: number;
  rocketT: number;
  firing: boolean;
  lance: Lance;
  respawnT: number;
  /** 0..1 how hard the engines push, for flame length and sound. */
  thrust: number;
}

export interface PlayerInput {
  moveX: number;
  moveZ: number;
  /** When set, the ship flies to this point instead of using moveX / moveZ. */
  target: { x: number; z: number } | null;
  fire: boolean;
  dash: boolean;
  nova: boolean;
  overdrive: boolean;
}

export interface RunStats {
  time: number;
  shots: number;
  hits: number;
  kills: number;
  spawned: number;
  rocks: number;
  grazes: number;
  pickups: number;
  salvage: number;
  hullDamage: number;
  shieldDamage: number;
  deaths: number;
  novas: number;
  overdrives: number;
  bestMultiplier: number;
  bossTime: number;
}

export interface RunConfig {
  seed: number;
  mode: GameMode;
  sector: SectorId;
  difficulty: DifficultyId;
  stats: PlayerStats;
}

/** intro: ship flies in. fight: normal play. boss: entrance scene. outro: boss is gone, ship leaves. */
export type RunPhase = 'intro' | 'fight' | 'boss' | 'outro' | 'complete' | 'over';
