/**
 * Shared types for the simulation.
 *
 * World axes: x is right, z points towards the player (the ship flies towards -z) and y is up.
 * Fights happen on the y = 0 plane. `y` is only used when something flies in from above or below,
 * and it cannot be hit until it is close to the plane.
 *
 * Headings: 0 looks along -z, positive turns to the left (same as three.js rotation.y).
 */

export type WeaponId = 'pulse' | 'scatter' | 'lance' | 'arc' | 'disc' | 'swarm' | 'rail';
export type PowerId =
  // guns
  | 'wings'
  | 'tempo'
  | 'heavy'
  | 'ricochet'
  | 'burn'
  | 'focus'
  | 'shatter'
  // friends
  | 'wingmen'
  | 'moons'
  | 'rack'
  | 'storm'
  // guard
  | 'cells'
  | 'nanites'
  | 'mirror'
  | 'phase'
  | 'rebirth'
  | 'reflex'
  // sun
  | 'hole'
  | 'sunray'
  | 'stasis'
  | 'overcharge';
/** What the Nova key sets off. */
export type SunId = 'nova' | 'hole' | 'sunray' | 'stasis';
export type GiftId = 'life' | 'cell' | 'hull';
/** What hangs in one of the gates. */
export type Card =
  | { kind: 'power'; id: PowerId; ranks: number }
  /** The weapon melts together with its partner and takes its super form. */
  | { kind: 'fusion'; id: WeaponId }
  /** For planes that have everything. */
  | { kind: 'gift'; id: GiftId };
/** Everything the player has unlocked so far. */
export interface Unlocked {
  powers: readonly PowerId[];
  weapons: readonly WeaponId[];
}
export type ShipId = 'kestrel' | 'mistral' | 'bastion';
export type DifficultyId = 'easy' | 'medium' | 'hard';
export type SectorId =
  | 'rime'
  | 'tempest'
  | 'foundry'
  | 'cinder'
  | 'corona'
  // beyond the sun
  | 'wake'
  | 'beacon'
  | 'nest'
  | 'glass'
  | 'horizon';
export type BossId =
  'harrow' | 'leviathan' | 'anvil' | 'twins' | 'eclipse' | 'loom' | 'pharos' | 'matriarch' | 'echo' | 'nyx';
export type EnemyId =
  | 'mite'
  | 'dart'
  | 'hornet'
  | 'weaver'
  | 'sower'
  | 'needle'
  | 'bulwark'
  | 'brood'
  | 'hound'
  | 'lash'
  | 'prism'
  | 'hydra'
  | 'pod'
  | 'mine';
export type PickupId =
  'power' | 'weapon' | 'shield' | 'repair' | 'missile' | 'drone' | 'nova' | 'life' | 'star' | 'salvage';
export type FriendlyShot = 'bolt' | 'pellet' | 'missile' | 'drone' | 'flame' | 'disc' | 'swarm' | 'slug' | 'splinter';
/** A veil is one link of a wall of light. */
export type HostileShot = 'orb' | 'needle' | 'heavy' | 'shard' | 'seeker' | 'veil';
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
  /** Who fired it, if the enemy did. */
  by: ThreatId;
  kind: FriendlyShot | HostileShot;
  dmg: number;
  life: number;
  /** How many more targets it may pass through. */
  pierce: number;
  /** Ids of everything it has hit, so a piercing shot does not hit the same thing twice. */
  hits: number[];
  /** Counts for the accuracy. */
  aimed: boolean;
  /** How often it may still jump on to another target. */
  jumps: number;
  /** Damage per second of the fire it starts. 0 means none. */
  burn: number;
  /** A missile that breaks into this many more. */
  split: number;
  /** A blade on its way back. */
  turned: boolean;
  heading: number;
  pheading: number;
  target: number;
  grazed: boolean;
}

export interface Enemy extends Mover, Ailments {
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
  /** Seconds until the attack comes that it glows for, and how many there were at the start. */
  warnT: number;
  warnMax: number;
  /** Above 0 while it is this ship's turn to attack. */
  turnT: number;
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
  /** How far a black hole has pulled it out of its own way. */
  tugX: number;
  tugZ: number;
}

/** What a hit can leave behind on an enemy or a part of a boss. */
export interface Ailments {
  /** Seconds it still burns, and how much that hurts per second. */
  burn: number;
  burnDps: number;
  /** 0..1, grows while the player stays on the same target. */
  focus: number;
  focusT: number;
}

export interface Rock extends Mover {
  by: ThreatId;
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
  /** Current face of a weapon crate, and everything it can show. */
  variant: WeaponId;
  faces: WeaponId[];
  value: number;
  life: number;
  pulled: boolean;
  /** Waits where it is until somebody comes. */
  stays: boolean;
}

export interface Beam extends Mover {
  by: ThreatId;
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

/** Burning space, from one point to another. It hurts everything on the enemy side. */
export interface Fire extends Mover {
  x2: number;
  z2: number;
  life: number;
  dps: number;
  /** How fast it spreads from the first point to the second one. */
  speed: number;
  /** Enemy shots burn up in it. */
  eats: boolean;
}

/** Three gates in front of the ship, one card in each. */
export interface Offer {
  cards: Card[];
  z: number;
  pz: number;
  age: number;
  /** Where the gates wait. */
  stop: number;
}

export type PartState = 'open' | 'armored' | 'dead' | 'hidden';

export interface BossPart extends Ailments {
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
  /** Seconds in which a dash breaks everything it touches. */
  dashSafe: number;
  dashT: number;
  dashCd: number;
  dashX: number;
  dashZ: number;
  dashSpin: number;
  weapon: WeaponId;
  level: number;
  powers: Partial<Record<PowerId, number>>;
  gifts: Record<GiftId, number>;
  sun: SunId;
  /** The weapon that has taken its super form. */
  fused: WeaponId | null;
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
  /** Seconds the ship is still made of light. */
  starT: number;
  /** Seconds until the second heart beats again. */
  heartT: number;
  wingT: number;
  wingmanT: number;
  stormT: number;
  moonA: number;
  pmoonA: number;
  /** Seconds until a moon can ram again, and until it can eat again. */
  moons: { hitT: number; restT: number }[];
  /** The fire behind a dash, while the dash lasts. */
  trail: Fire | null;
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
  /** Takes the first, second or third card. 0 means none. */
  pick: 0 | 1 | 2 | 3;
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

/** One thing that the first level teaches. */
export type LessonId = 'move' | 'fire' | 'pickup' | 'dash' | 'shield' | 'nova' | 'overdrive' | 'gates';

/** Dangers that are neither a ship nor a boss. */
export type HazardId =
  | 'rock'
  | 'comet'
  | 'wall'
  | 'veil'
  | 'fuse'
  | 'barrage'
  | 'traffic'
  | 'bolt'
  | 'press'
  | 'sweep'
  | 'thread'
  | 'beat'
  | 'mirror'
  | 'stream'
  | 'faller';

/** Everything that can hurt the ship. Each of them gets a name card when it comes for the first time. */
export type ThreatId = EnemyId | BossId | HazardId | 'elite';

/** Where a flight goes on after it was lost, with everything the plane had there. */
export interface Checkpoint {
  /** 1 to 3 is right after a gate, 4 right before the boss. */
  stage: number;
  weapon: WeaponId;
  level: number;
  missiles: number;
  overdrive: number;
  /** Everything chosen in the gates so far. */
  taken: readonly Card[];
  points: number;
  stats: RunStats;
  hitBy: Partial<Record<ThreatId, number>>;
  /** Ships lost in all tries so far. */
  deaths: number;
}

/** One rule that is different, see content/twists.ts. */
export type TwistId = 'swarm' | 'rain' | 'feast' | 'glass' | 'slow';

export interface RunConfig {
  seed: number;
  mode: GameMode;
  sector: SectorId;
  difficulty: DifficultyId;
  stats: PlayerStats;
  /** What the first level still has to teach. Nothing, if not given. */
  lessons?: readonly LessonId[];
  /** Dangers that the player has met before. They need no introduction. */
  known?: readonly ThreatId[];
  from?: Checkpoint;
  /** Flights lost in a row before this one. Every one of them sends one more ship, where the mode allows it. */
  tries?: number;
  /** What the pilot decided earlier. One ship is on its way home with two people. */
  lent?: boolean;
  /** Those two fly along now, one on each side. */
  friends?: boolean;
  /** The nest was left alone, and Mites do not shoot at the pilot any more. */
  truce?: boolean;
  /** The rule of the day. */
  twist?: TwistId;
  /** Powers from earlier levels. */
  cards?: readonly Card[];
  /** What can hang in the gates. Everything, if not given. */
  open?: Unlocked;
}

/** intro: ship flies in. fight: normal play. boss: entrance scene. outro: boss is gone, ship leaves. */
export type RunPhase = 'intro' | 'fight' | 'boss' | 'outro' | 'complete' | 'over';
