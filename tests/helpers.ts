import { buildStats, type UpgradeLevels } from '@/content/ships';
import { SECTOR_ORDER } from '@/content/sectors';
import type { Profile } from '@/game/profile';
import { bringAlong, openFor } from '@/game/road';
import { Bot, idleInput } from '@/sim/bot';
import type { SimEvent } from '@/sim/events';
import { createRun } from '@/sim/run';
import type {
  Card,
  Checkpoint,
  DifficultyId,
  Enemy,
  GameMode,
  LessonId,
  PlayerInput,
  SectorId,
  ShipId,
  ThreatId,
  TwistId,
  Unlocked,
  WeaponId,
} from '@/sim/types';
import type { World } from '@/sim/world';
import { STEP } from '@/sim/config';

export interface RunOptions {
  seed?: number;
  mode?: GameMode;
  sector?: SectorId;
  difficulty?: DifficultyId;
  ship?: ShipId;
  upgrades?: UpgradeLevels;
  weapon?: WeaponId;
  lives?: number;
  /** Powers from earlier levels. */
  cards?: readonly Card[];
  open?: Unlocked;
  lessons?: readonly LessonId[];
  /** Everything, if this is left out. */
  known?: readonly ThreatId[];
  from?: Checkpoint;
  /** Flights lost before this one. */
  tries?: number;
  /** What was decided earlier, see RunConfig. */
  lent?: boolean;
  friends?: boolean;
  truce?: boolean;
  twist?: TwistId;
}

/**
 * The plane a player really has when a sector is flown for the first time: the usual powers from all levels
 * before it and the same amount of every upgrade.
 */
export const usualPlane = (sector: SectorId, level = SECTOR_ORDER.indexOf(sector)): RunOptions => {
  const n = Math.min(5, Math.max(0, Math.round(level)));
  const before = SECTOR_ORDER.slice(0, SECTOR_ORDER.indexOf(sector));
  const sectors = Object.fromEntries(before.map((id) => [id, { cleared: true }]));
  return {
    sector,
    upgrades: { hull: n, shield: n, regen: n, damage: n, rate: n, missiles: n, nova: n },
    cards: bringAlong({ road: {}, sectors }, sector),
    open: openFor({ sectors: sectors as Profile['sectors'] }),
  };
};

export const makeRun = (o: RunOptions = {}): World => {
  const stats = buildStats(o.ship ?? 'kestrel', o.upgrades ?? {}, o.weapon);
  if (o.lives !== undefined) stats.lives = o.lives;
  return createRun({
    seed: o.seed ?? 1,
    mode: o.mode ?? 'sector',
    sector: o.sector ?? 'rime',
    difficulty: o.difficulty ?? 'medium',
    stats,
    ...(o.cards && { cards: o.cards }),
    ...(o.open && { open: o.open }),
    ...(o.lessons && { lessons: o.lessons }),
    ...(o.known && { known: o.known }),
    ...(o.from && { from: o.from }),
    ...(o.tries && { tries: o.tries }),
    ...(o.lent && { lent: true }),
    ...(o.friends && { friends: true }),
    ...(o.truce && { truce: true }),
    ...(o.twist && { twist: o.twist }),
  });
};

/** A world without its wave script, so a test can place things by hand. */
export const emptyRun = (o: RunOptions = {}): World => {
  const w = makeRun(o);
  w.script.stopAll();
  w.setPhase('fight');
  w.player.z = w.player.pz = 2;
  w.player.x = w.player.px = 0;
  return w;
};

export const steps = (
  w: World,
  seconds: number,
  input: PlayerInput | ((w: World) => PlayerInput) = idleInput(),
): SimEvent[] => {
  const events: SimEvent[] = [];
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) {
    w.step(typeof input === 'function' ? input(w) : input);
    events.push(...w.drainEvents());
  }
  return events;
};

/** A practice target that never moves, shoots or dies. */
export const dummy = (w: World, x: number, z: number, o: Partial<Enemy> = {}): Enemy =>
  w.spawnEnemy('brood', x, z, { state: 99, hp: 1e9, maxHp: 1e9, ...o })!;

/** Fires for a while and keeps targets where they are: their own behaviour would move them. */
export const hold = (
  w: World,
  seconds: number,
  targets: [Enemy, number, number][],
  input: PlayerInput = { ...idleInput(), fire: true },
): SimEvent[] =>
  steps(w, seconds, () => {
    for (const [e, x, z] of targets) Object.assign(e, { x, z, hx: x, hz: z, timer: 0, fireT: 99, b: 99 });
    return input;
  });

/** What makes the levels beyond the sun different from each other. */
export type Rule = 'threads' | 'beat' | 'brood' | 'glass' | 'tide';

/** The rules that are in force right now. */
export const rulesOf = (w: World): Rule[] => {
  const list: Rule[] = [];
  let threads = 0;
  let rays = 0;
  for (let i = 0; i < w.beams.count; i++) {
    const b = w.beams.items[i]!;
    // Threads hang from guns far away and burn for a long time. The rays of the beat all come from one point.
    if (b.live > 1 && b.z === -90) threads++;
    if (b.live > 0 && b.z === -86) rays++;
  }
  if (threads >= 4) list.push('threads');
  if (rays >= 5) list.push('beat');
  if (w.glass.left > 0) list.push('glass');
  if (w.stream.left > 0) list.push('tide');
  for (let i = 0; i < w.enemies.count; i++) {
    if (w.enemies.items[i]!.kind !== 'pod') continue;
    list.push('brood');
    break;
  }
  return list;
};

/**
 * An average player. It is the same autopilot, but it sees everything late, thinks less often and keeps less
 * distance. The perfect autopilot says whether a sector can be won, this one says how hard it feels.
 */
export class Human extends Bot {
  constructor(skill = 0.35, reaction = 0.3) {
    super(skill, reaction);
  }
}

/** So many moving things can a person follow with the eyes at the same time. */
const ATTENTION = 4;

/**
 * Somebody who has never played a game like this. Sees everything half a second late, looks only at the few things
 * that arrive next, and flies with the arrow keys alone. The first levels have to be fair to this pilot.
 */
export class Beginner extends Human {
  constructor() {
    super(0.35, 0.45);
    // One thing after the other: the next decision comes when the last one has reached the fingers.
    this.pace = Math.round(0.46 / STEP);
  }

  override think(w: World): PlayerInput {
    const input = super.think(this.look(w));
    input.dash = input.nova = input.overdrive = false;
    return input;
  }

  /** The same world, but only with what this pilot has noticed. */
  private look(w: World): World {
    const { player: p } = w;
    const all: { id: number; at: number }[] = [];
    const note = (it: { id: number; x: number; z: number; r: number }): void => {
      if (it.z < -56) return;
      all.push({ id: it.id, at: Math.hypot(it.x - p.x, it.z - p.z) - it.r });
    };
    w.hostile.forEach(note);
    w.rocks.forEach(note);
    w.enemies.forEach((e) => Math.abs(e.y) < 3 && note(e));
    if (all.length <= ATTENTION) return w;
    const seen = new Set(
      all
        .sort((a, b) => a.at - b.at)
        .slice(0, ATTENTION)
        .map((it) => it.id),
    );
    const only = <T extends { id: number }>(pool: { count: number; items: readonly T[] }): unknown => {
      const items = pool.items.slice(0, pool.count).filter((it) => seen.has(it.id));
      return { items, count: items.length, forEach: (fn: (it: T) => void) => items.forEach(fn) };
    };
    return Object.create(w, {
      hostile: { value: only(w.hostile) },
      rocks: { value: only(w.rocks) },
      // The one it shoots at is always in its mind.
      enemies: { value: w.enemies },
    }) as World;
  }
}

/** The pilots that measure the game. */
export const PILOTS = {
  beginner: () => new Beginner(),
  average: () => new Human(),
  /** Somebody who has played shooters before. */
  good: () => new Human(0.75, 0.16),
  /** Somebody who has practised this sector for a while. */
  expert: () => new Human(0.92, 0.1),
  perfect: () => new Bot(1),
} satisfies Record<string, () => Bot>;
export type PilotId = keyof typeof PILOTS;

export interface BotResult {
  world: World;
  events: SimEvent[];
  /** When the radio and the boss warning were heard. */
  timeline: { t: string; time: number; line?: string }[];
  seconds: number;
  peak: { hostile: number; friendly: number; enemies: number; rocks: number; pickups: number };
}

/** Lets the autopilot play until the run ends or the time is up. */
export const playWithBot = (
  w: World,
  limit: number,
  skill: number | Bot = 1,
  watch?: (w: World) => void,
): BotResult => {
  const bot = typeof skill === 'number' ? new Bot(skill) : skill;
  const events: SimEvent[] = [];
  const timeline: BotResult['timeline'] = [];
  const peak = { hostile: 0, friendly: 0, enemies: 0, rocks: 0, pickups: 0 };
  let n = 0;
  while (!w.finished && n * STEP < limit) {
    w.step(bot.think(w));
    for (const e of w.drainEvents()) {
      events.push(e);
      if (e.t === 'radio') timeline.push({ t: e.t, time: w.time, line: e.line });
      if (e.t === 'bossWarning') timeline.push({ t: e.t, time: w.time });
    }
    peak.hostile = Math.max(peak.hostile, w.hostile.count);
    peak.friendly = Math.max(peak.friendly, w.friendly.count);
    peak.enemies = Math.max(peak.enemies, w.enemies.count);
    peak.rocks = Math.max(peak.rocks, w.rocks.count);
    peak.pickups = Math.max(peak.pickups, w.pickups.count);
    watch?.(w);
    n++;
  }
  return { world: w, events, timeline, seconds: n * STEP, peak };
};
