import { damp } from '@/core/math';
import { Pool } from '@/core/pool';
import { Rng } from '@/core/rng';
import { ScriptRunner } from '@/core/script';
import { DIFFICULTIES, ENEMIES, FIRE, ROCKS, type DifficultyDef } from '@/content/enemies';
import type { PathId } from '@/content/paths';
import { PATHS } from '@/content/paths';
import { SECTORS } from '@/content/sectors';
import { THREAT_ORDER } from '@/content/threats';
import { POWER_ORDER } from '@/content/powers';
import { twisted } from '@/content/twists';
import { DRONE, NOVA, OVERDRIVE, WEAPON_ORDER } from '@/content/weapons';
import { updateBeams } from './beams';
import { updateBoss } from './boss';
import { maxLevel, takeCard } from './cards';
import { resolveCollisions } from './collisions';
import { ARENA, ENEMY_SIZE, IN_VIEW, INTRO_TIME, LIMITS, MEETING_TIME, OUTRO_TIME, RETRY_TIME, STEP } from './config';
import { updateEnemies } from './enemies';
import type { SimEvent } from './events';
import { updateBurns, updateFires } from './fires';
import { updateGates } from './gates';
import { heatOf, moreAttackers, warning } from './heat';
import { Loot } from './loot';
import { updatePickups } from './pickups';
import { createPlayer, updatePlayer } from './player';
import { enemyTime, STILL, updatePowers } from './powers';
import { Score } from './score';
import { updateShots } from './shots';
import type {
  Beam,
  Boss,
  Card,
  Checkpoint,
  Enemy,
  EnemyId,
  Fire,
  HostileShot,
  LessonId,
  Offer,
  Pickup,
  PickupId,
  Player,
  PlayerInput,
  Rock,
  RockSize,
  RunConfig,
  RunPhase,
  RunStats,
  Shot,
  ThreatId,
  Unlocked,
  WeaponId,
} from './types';

const mover = () => ({ id: 0, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vz: 0, r: 1, age: 0 });

const newShot = (): Shot => ({
  ...mover(),
  by: 'rock',
  kind: 'bolt',
  dmg: 0,
  life: 0,
  pierce: 0,
  hits: [],
  aimed: false,
  jumps: 0,
  burn: 0,
  split: 0,
  turned: false,
  heading: 0,
  pheading: 0,
  target: 0,
  grazed: false,
});

const newEnemy = (): Enemy => ({
  ...mover(),
  kind: 'mite',
  elite: false,
  hp: 0,
  maxHp: 0,
  shield: 0,
  shieldMax: 0,
  shieldDown: 0,
  heading: 0,
  pheading: 0,
  bank: 0,
  pbank: 0,
  flash: 0,
  charge: 0,
  warnT: 0,
  warnMax: 1,
  turnT: 0,
  path: null,
  dist: 0,
  speed: 0,
  mirror: 1,
  offX: 0,
  offZ: 0,
  sx: 0,
  sy: 0,
  sz: 0,
  hx: 0,
  hz: 0,
  state: 0,
  timer: 0,
  fireT: 0,
  burst: 0,
  a: 0,
  b: 0,
  dead: false,
  tugX: 0,
  tugZ: 0,
  burn: 0,
  burnDps: 0,
  focus: 0,
  focusT: 9,
});

const newRock = (): Rock => ({
  ...mover(),
  by: 'rock',
  size: 0,
  hp: 0,
  maxHp: 0,
  flash: 0,
  variant: 0,
  spin: 0,
  axisX: 0,
  axisY: 1,
  axisZ: 0,
  angle: 0,
  pangle: 0,
  rich: false,
});

const newPickup = (): Pickup => ({
  ...mover(),
  kind: 'salvage',
  variant: 'pulse',
  faces: [],
  value: 0,
  life: 0,
  pulled: false,
  stays: false,
});

const newBeam = (): Beam => ({
  ...mover(),
  by: 'rock',
  heading: 0,
  pheading: 0,
  len: 0,
  width: 0,
  warm: 0,
  live: 0,
  dmg: 0,
  follow: null,
});

const newFire = (): Fire => ({ ...mover(), x2: 0, z2: 0, life: 0, dps: 0, speed: 0, eats: false });

/** A current that carries the ship along, in units per second. */
export interface Stream {
  x: number;
  z: number;
  toX: number;
  toZ: number;
  left: number;
}

/** A black hole. Everything on the enemy side within `reach` falls into it. */
export interface Hole {
  x: number;
  z: number;
  left: number;
  life: number;
  reach: number;
  core: number;
  dps: number;
}

export interface NovaWave {
  active: boolean;
  x: number;
  z: number;
  r: number;
  pr: number;
  hit: Set<number>;
  /** Shots it has wiped away. */
  swept: number;
}

export interface Meeting {
  id: ThreatId;
  who: number;
  /** Seconds until time runs on. */
  left: number;
}

export interface ActiveLesson {
  id: LessonId;
  /** The enemy side waits until it is done. */
  still: boolean;
  done: boolean;
  /** When it began. */
  since: number;
}

/**
 * The whole game state plus the rules that move it forward.
 *
 * Nothing in here knows about graphics or sound. `step` advances the game by a fixed amount
 * of time, and everything noteworthy is pushed into `events` for others to read.
 */
export class World {
  readonly config: RunConfig;
  readonly difficulty: DifficultyDef;
  readonly rng: Rng;
  readonly player: Player;
  readonly friendly = new Pool<Shot>(LIMITS.friendlyShots, newShot);
  readonly hostile = new Pool<Shot>(LIMITS.hostileShots, newShot);
  readonly enemies = new Pool<Enemy>(LIMITS.enemies, newEnemy);
  readonly rocks = new Pool<Rock>(LIMITS.rocks, newRock);
  readonly pickups = new Pool<Pickup>(LIMITS.pickups, newPickup);
  readonly beams = new Pool<Beam>(LIMITS.beams, newBeam);
  readonly fires = new Pool<Fire>(LIMITS.fires, newFire);
  readonly novaWave: NovaWave = { active: false, x: 0, z: 0, r: 0, pr: 0, hit: new Set(), swept: 0 };
  readonly hole: Hole = { x: 0, z: 0, left: 0, life: 1, reach: 0, core: 0, dps: 0 };
  /** The giant beam from the ship. */
  readonly ray = { left: 0, life: 1, dps: 0 };
  /** What the ship will do about the hits of this step. */
  readonly pending = { mirror: false, blast: false, mercy: 0 };
  readonly stream: Stream = { x: 0, z: 0, toX: 0, toZ: 0, left: 0 };
  /** Walls that send shots back, for as long as they stand. */
  readonly glass = { left: 0, life: 1 };
  readonly script = new ScriptRunner();
  readonly bossScript = new ScriptRunner();
  readonly score = new Score();
  readonly loot: Loot;
  readonly stats: RunStats = {
    time: 0,
    shots: 0,
    hits: 0,
    kills: 0,
    spawned: 0,
    rocks: 0,
    grazes: 0,
    pickups: 0,
    salvage: 0,
    hullDamage: 0,
    shieldDamage: 0,
    deaths: 0,
    novas: 0,
    overdrives: 0,
    bestMultiplier: 1,
    bossTime: 0,
  };

  boss: Boss | null = null;
  /** Three gates, while the player chooses a power. */
  offer: Offer | null = null;
  /** Everything chosen in this flight. */
  readonly taken: Card[] = [];
  /** What can hang in the gates. */
  readonly open: Unlocked;
  events: SimEvent[] = [];
  phase: RunPhase = 'intro';
  /** Seconds in the current phase. */
  phaseT = 0;
  time = 0;
  /** How fast time runs for the enemy side. 1 normally, less in Overdrive. */
  hostileScale = 1;
  /** Seconds the enemy stands still, or is only slow, and until the next near miss slows it again. */
  stillT = 0;
  slowT = 0;
  reflexT = 0;
  waveIndex = 0;
  waveTotal = 0;
  /** How strong the enemy is by now. */
  heat = heatOf(1);
  /** Whatever attacks right now. Shots, beams and rocks remember it. */
  source: ThreatId = 'rock';
  /** How often a Nova has saved the ship in this flight. */
  rescues = 0;
  /** How often the ship was hit, and by whom. */
  readonly hitBy: Partial<Record<ThreatId, number>> = {};
  lastHit: ThreatId | null = null;
  /** Wren has said something at the start of a new try. */
  greeted = false;
  /** What the pilot still has to learn. */
  readonly lessons: Set<LessonId>;
  lesson: ActiveLesson | null = null;
  readonly known: Set<ThreatId>;
  /** The name card that is up, and the enemy it belongs to. Zero if it is not an enemy. */
  meeting: Meeting | null = null;
  /** More cards that wait for their turn. */
  private readonly toMeet: Meeting[] = [];
  checkpoint: Checkpoint | null;

  private nextId = 1;

  constructor(config: RunConfig) {
    this.config = config;
    this.difficulty = twisted(DIFFICULTIES[config.difficulty], config.twist);
    if (config.mode === 'sector') this.heatUp(SECTORS[config.sector].index);
    this.rng = new Rng(config.seed);
    this.player = createPlayer(config.stats);
    this.loot = new Loot(this);
    this.open = config.open ?? { powers: POWER_ORDER, weapons: WEAPON_ORDER };
    for (const card of config.cards ?? []) takeCard(this, card);
    this.lessons = new Set(config.lessons);
    this.known = new Set(config.known ?? THREAT_ORDER);
    this.checkpoint = config.from ?? null;
    this.player.lives += Math.min(this.difficulty.reserves, config.tries ?? 0);
    if (config.lent) this.player.lives = Math.max(1, this.player.lives - 1);
    this.callFriends();
    if (config.from) {
      this.goOn(config.from);
      // Whoever tries again does not want to watch the ship fly in.
      this.phaseT = INTRO_TIME - RETRY_TIME;
    }
  }

  /** Back to a checkpoint, with a full set of ships. */
  private goOn(from: Checkpoint): void {
    const { player: p } = this;
    const { gates, waves } = SECTORS[this.config.sector];
    this.waveTotal = waves;
    this.waveIndex = gates[from.stage - 1] ?? waves;
    p.weapon = from.weapon;
    for (const card of from.taken) {
      this.taken.push(card);
      takeCard(this, card);
    }
    p.level = Math.min(maxLevel(p), Math.max(p.level, from.level));
    p.missiles = Math.max(p.missiles, from.missiles);
    p.overdrive = from.overdrive;
    Object.assign(this.stats, from.stats, { deaths: from.deaths });
    Object.assign(this.hitBy, from.hitBy);
    p.lives += this.score.resume(from.points);
  }

  /** From here the flight goes on if it is lost, but only where the mode allows it. */
  save(stage: number): void {
    this.callFriends();
    if (!this.difficulty.saves.includes(stage) || this.checkpoint?.stage === stage) return;
    const { player: p, stats, score } = this;
    this.checkpoint = {
      stage,
      weapon: p.weapon,
      level: p.level,
      missiles: p.missiles,
      overdrive: p.overdrive,
      taken: [...this.taken],
      points: score.points,
      stats: { ...stats },
      hitBy: { ...this.hitBy },
      deaths: stats.deaths,
    };
    this.emit({ t: 'checkpoint', stage });
  }

  /** They keep up with the ship. If one was shot away, the next gate brings it back. */
  private callFriends(): void {
    if (!this.config.friends) return;
    this.player.drones = DRONE.max;
    this.player.droneT = DRONE.time;
  }

  /** The player knows how to fly, or wants to find out alone. */
  skipLessons(): void {
    this.lessons.clear();
  }

  /** Something the pilot has never seen gets a name card, and time runs slowly while it is up. */
  meet(id: ThreatId, who = 0): void {
    if (this.known.has(id)) return;
    this.known.add(id);
    this.toMeet.push({ id, who, left: MEETING_TIME });
  }

  /** Everything new that can be seen by now. */
  private lookAround(): void {
    const seen = (it: { x: number; y: number; z: number }): boolean =>
      it.z > IN_VIEW.z && Math.abs(it.x) < IN_VIEW.x && Math.abs(it.y) < IN_VIEW.y;
    this.enemies.forEach((e) => {
      if (!seen(e)) return;
      this.meet(e.kind, e.id);
      if (e.elite) this.meet('elite', e.id);
    });
    this.rocks.forEach((r) => seen(r) && this.meet(r.by));
  }

  private updateMeeting(dt: number): void {
    if (this.meeting) {
      this.meeting.left -= dt;
      // The ship is in no hurry while somebody reads.
      this.player.invuln = Math.max(this.player.invuln, 0.5);
      if (this.meeting.left <= 0) this.meeting = null;
      return;
    }
    if (this.phase !== 'fight' || this.offer || this.lesson) return;
    if (this.known.size < THREAT_ORDER.length) this.lookAround();
    const next = this.toMeet.shift();
    if (!next) return;
    this.meeting = next;
    this.emit({ t: 'meet', id: next.id });
  }

  heatUp(level: number): void {
    this.heat = heatOf(level, this.difficulty.climb);
  }

  /** How often the enemy attacks. 1 is the first sector on Medium. */
  get tempo(): number {
    return this.difficulty.fireRate * this.heat.rate;
  }

  /** So many ships may attack at the same time. The others wait for their turn. */
  get attackers(): number {
    return this.difficulty.attackers + moreAttackers(this.heat);
  }

  /** How long a warning of `seconds` lasts here. The heat takes a little of it away, but never most of it. */
  warn(seconds: number, hurry = 1): number {
    return warning(seconds, this.heat.rate * hurry) * this.difficulty.warn;
  }

  /** How fast something with this speed really is here. */
  pace(speed: number): number {
    return speed * this.difficulty.shotSpeed * this.heat.speed;
  }

  newId(): number {
    return this.nextId++;
  }

  emit(event: SimEvent): void {
    this.events.push(event);
  }

  /** Hands over all events since the last call. */
  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  setPhase(phase: RunPhase): void {
    this.phase = phase;
    this.phaseT = 0;
  }

  /** True while the player can steer and shoot. */
  get playable(): boolean {
    return this.phase === 'intro' || this.phase === 'fight';
  }

  get finished(): boolean {
    return this.phase === 'complete' || this.phase === 'over';
  }

  step(input: PlayerInput): void {
    const dt = STEP;
    if (this.finished) return;
    this.time += dt;
    this.phaseT += dt;
    if (this.phase === 'fight' && !this.lesson && !this.meeting) this.stats.time += dt;

    this.hostileScale = Math.max(STILL, damp(this.hostileScale, enemyTime(this, OVERDRIVE.slow), 9, dt));
    const hdt = dt * this.hostileScale;

    this.updatePhase();
    // The run has just ended. Everything stays where it is for the last picture.
    if (this.finished) return;
    this.source = 'rock';
    this.updateMeeting(dt);
    if (this.phase === 'fight') this.script.update(hdt);
    // Nobody is hurt while the enemy waits for a lesson to end.
    if (this.lesson?.still) this.player.invuln = Math.max(this.player.invuln, this.lesson.done ? 1 : 0.2);

    this.updateStream(hdt);
    updatePlayer(this, input, dt);
    updateGates(this, input, dt);
    updateShots(this, dt, hdt);
    updateEnemies(this, hdt);
    updateBoss(this, hdt);
    this.source = 'rock';
    this.updateRocks(hdt);
    updateBeams(this, hdt);
    updatePickups(this, dt);
    this.updateNova(dt);
    updatePowers(this, dt);
    updateFires(this, dt);
    updateBurns(this, dt);
    resolveCollisions(this, dt);
    this.score.update(this, dt);
  }

  private updatePhase(): void {
    if (this.phase === 'intro' && this.phaseT >= INTRO_TIME) this.setPhase('fight');
    if (this.phase === 'outro' && this.phaseT >= OUTRO_TIME) {
      this.setPhase('complete');
      this.emit({ t: 'sectorClear' });
    }
  }

  // ---------------------------------------------------------------- spawning

  spawnEnemy(kind: EnemyId, x: number, z: number, options: Partial<Enemy> = {}): Enemy | null {
    const e = this.enemies.spawn();
    if (!e) return null;
    const def = ENEMIES[kind];
    const elite = options.elite ?? false;
    const toughness = this.difficulty.hp * this.heat.hp * (elite ? 2.3 : 1);
    Object.assign(e, newEnemy());
    e.id = this.newId();
    e.kind = kind;
    e.elite = elite;
    e.hp = e.maxHp = def.hp * toughness;
    e.shield = e.shieldMax = def.shield * toughness;
    e.r = def.r * ENEMY_SIZE[kind] * (elite ? 1.15 : 1);
    e.x = e.px = e.sx = x;
    e.z = e.pz = e.sz = z;
    e.hx = x;
    e.hz = z;
    e.heading = e.pheading = Math.PI;
    Object.assign(e, options);
    e.elite = elite;
    e.py = e.y;
    e.sy = e.y;
    if (kind !== 'mine') this.stats.spawned++;
    return e;
  }

  /** Spawns something that follows one of the prepared flight paths. */
  spawnOnPath(
    kind: EnemyId,
    path: PathId,
    options: {
      mirror?: boolean;
      speed?: number;
      offX?: number;
      offZ?: number;
      elite?: boolean;
      shooter?: boolean;
    } = {},
  ): Enemy | null {
    const curve = PATHS[path];
    const mirror = options.mirror ? -1 : 1;
    const x = curve.points[0]! * mirror + (options.offX ?? 0);
    const y = curve.points[1]!;
    const z = curve.points[2]! + (options.offZ ?? 0);
    return this.spawnEnemy(kind, x, z, {
      y,
      path: curve,
      mirror,
      speed: options.speed ?? 22,
      offX: options.offX ?? 0,
      offZ: options.offZ ?? 0,
      elite: options.elite ?? false,
      a: options.shooter && !(kind === 'mite' && this.config.truce) ? 1 : 0,
      fireT: 0.8 + this.rng.next() * 1.2,
    });
  }

  spawnRock(size: RockSize, x: number, z: number, vx: number, vz: number, rich = false): Rock | null {
    const rock = this.rocks.spawn();
    if (!rock) return null;
    const def = ROCKS[size]!;
    const { rng } = this;
    Object.assign(rock, newRock());
    rock.id = this.newId();
    rock.by = this.source;
    rock.size = size;
    rock.x = rock.px = x;
    rock.z = rock.pz = z;
    rock.vx = vx;
    rock.vz = vz;
    rock.r = def.r * rng.range(0.9, 1.12);
    rock.hp = rock.maxHp = def.hp * this.difficulty.hp * this.heat.hp * (rich ? 1.5 : 1);
    rock.variant = rng.int(0, 7);
    rock.spin = rng.range(0.5, 2) * rng.sign() * (1.5 - size * 0.32);
    const theta = rng.range(0, Math.PI * 2);
    const u = rng.range(-1, 1);
    const s = Math.sqrt(1 - u * u);
    rock.axisX = s * Math.cos(theta);
    rock.axisY = u;
    rock.axisZ = s * Math.sin(theta);
    rock.angle = rock.pangle = rng.range(0, Math.PI * 2);
    rock.rich = rich;
    return rock;
  }

  /** Fires an enemy shot. Difficulty and heat make it faster. */
  shootHostile(
    kind: HostileShot,
    x: number,
    z: number,
    heading: number,
    speed: number,
    dmg: number = FIRE.shot,
    r = 0.42,
  ): Shot | null {
    const s = this.hostile.spawn();
    if (!s) return null;
    const v = this.pace(speed);
    s.id = this.newId();
    s.by = this.source;
    s.kind = kind;
    s.x = s.px = x;
    s.z = s.pz = z;
    s.y = s.py = 0;
    s.vx = -Math.sin(heading) * v;
    s.vz = -Math.cos(heading) * v;
    s.heading = s.pheading = heading;
    s.dmg = dmg;
    s.r = r;
    s.age = 0;
    s.life = 14;
    s.pierce = 0;
    s.target = 0;
    s.turned = false;
    s.grazed = false;
    return s;
  }

  spawnPickup(kind: PickupId, x: number, z: number, value = 1): Pickup | null {
    const p = this.pickups.spawn();
    if (!p) return null;
    const { rng } = this;
    p.id = this.newId();
    p.kind = kind;
    if (kind === 'weapon') this.fillCrate(p);
    p.value = value;
    p.x = p.px = x;
    p.z = p.pz = z;
    p.y = p.py = 0;
    p.age = 0;
    p.pulled = false;
    p.stays = false;
    if (kind === 'salvage') {
      const a = rng.range(0, Math.PI * 2);
      const v = rng.range(3, 11);
      p.vx = Math.cos(a) * v;
      p.vz = Math.sin(a) * v;
      p.r = 0.4;
      p.life = 9;
    } else {
      p.vx = rng.range(-2, 2);
      p.vz = -5;
      p.r = 1.05;
      p.life = 15;
    }
    return p;
  }

  /** A weapon crate shows the weapon of the player and two others. */
  private fillCrate(p: Pickup): void {
    const mine = this.player.weapon;
    const others = this.open.weapons.filter((id) => id !== mine);
    const faces: WeaponId[] = [mine];
    while (faces.length < 3 && others.length > 0) {
      faces.push(...others.splice(this.rng.int(0, others.length - 1), 1));
    }
    p.faces = faces;
    p.variant = mine;
  }

  spawnBeam(options: {
    x: number;
    z: number;
    heading: number;
    len?: number;
    width: number;
    warm: number;
    live: number;
    dmg?: number;
    follow?: (beam: Beam) => boolean;
    by?: ThreatId;
  }): Beam | null {
    const b = this.beams.spawn();
    if (!b) return null;
    b.id = this.newId();
    b.by = options.by ?? this.source;
    b.x = b.px = options.x;
    b.z = b.pz = options.z;
    b.y = b.py = 0;
    b.vx = b.vz = 0;
    b.heading = b.pheading = options.heading;
    b.len = options.len ?? 110;
    b.width = options.width;
    b.warm = options.warm;
    b.live = options.live;
    b.dmg = options.dmg ?? FIRE.beam;
    b.age = 0;
    b.r = 0;
    b.follow = options.follow ?? null;
    this.emit({ t: 'beamWarn', x: b.x, z: b.z });
    return b;
  }

  /** Heading from a point towards the player, optionally leading the target. */
  aim(x: number, z: number, lead = 0): number {
    const p = this.player;
    const tx = p.x + p.vx * lead;
    const tz = p.z + p.vz * lead;
    return Math.atan2(-(tx - x), -(tz - z));
  }

  /** Clears every enemy shot, for example when a boss dies. Returns how many were removed. */
  clearHostileShots(): number {
    const n = this.hostile.count;
    this.hostile.clear();
    this.beams.clear();
    return n;
  }

  // ---------------------------------------------------------------- small updates

  private updateRocks(dt: number): void {
    const { rocks } = this;
    for (let i = rocks.count - 1; i >= 0; i--) {
      const r = rocks.items[i]!;
      r.px = r.x;
      r.pz = r.z;
      r.py = r.y;
      r.pangle = r.angle;
      r.x += r.vx * dt;
      r.z += r.vz * dt;
      r.angle += r.spin * dt;
      r.age += dt;
      r.flash = Math.max(0, r.flash - dt * 9);
      const gone = r.vz < 0 ? r.z < ARENA.cullTop : r.z > ARENA.cullZ + r.r;
      if (gone || Math.abs(r.x) > ARENA.cullX) rocks.free(i);
    }
  }

  private updateStream(dt: number): void {
    const s = this.stream;
    s.left -= dt;
    const on = s.left > 0 && this.phase === 'fight' ? 1 : 0;
    s.x = damp(s.x, s.toX * on, 3, dt);
    s.z = damp(s.z, s.toZ * on, 3, dt);
    this.glass.left = this.phase === 'fight' ? Math.max(0, this.glass.left - dt) : 0;
  }

  private updateNova(dt: number): void {
    const n = this.novaWave;
    if (!n.active) return;
    n.pr = n.r;
    n.r += dt * NOVA.speed;
    if (n.r > NOVA.maxR) n.active = false;
  }
}
