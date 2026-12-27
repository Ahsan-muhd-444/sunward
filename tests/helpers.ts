import { buildStats, type UpgradeLevels } from '@/content/ships';
import { Bot, idleInput } from '@/sim/bot';
import type { SimEvent } from '@/sim/events';
import { createRun } from '@/sim/run';
import type { DifficultyId, GameMode, PlayerInput, SectorId, ShipId, WeaponId } from '@/sim/types';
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
}

export const makeRun = (o: RunOptions = {}): World => {
  const stats = buildStats(o.ship ?? 'kestrel', o.upgrades ?? {}, o.weapon);
  if (o.lives !== undefined) stats.lives = o.lives;
  return createRun({
    seed: o.seed ?? 1,
    mode: o.mode ?? 'sector',
    sector: o.sector ?? 'rime',
    difficulty: o.difficulty ?? 'pilot',
    stats,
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

export interface BotResult {
  world: World;
  events: SimEvent[];
  /** When the radio and the boss warning were heard. */
  timeline: { t: string; time: number; line?: string }[];
  seconds: number;
  peak: { hostile: number; friendly: number; enemies: number; rocks: number; pickups: number };
}

/** Lets the autopilot play until the run ends or the time is up. */
export const playWithBot = (w: World, limit: number, skill = 1, watch?: (w: World) => void): BotResult => {
  const bot = new Bot(skill);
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
