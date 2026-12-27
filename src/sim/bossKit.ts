import { clamp } from '@/core/math';
import type { Script } from '@/core/script';
import { estimateDps } from '@/content/weapons';
import { BOSS_SIZE } from './config';
import type { Boss, BossId, BossPart, PartState } from './types';
import type { World } from './world';

/**
 * Shared tools for writing bosses.
 * This file must not import the bosses themselves: they import it, and `boss.ts` ties both together.
 */

export interface BossDef {
  id: BossId;
  score: number;
  /** Creates the parts and sets the start position. */
  create(w: World, b: Boss): void;
  /** Moves the boss during its entrance. `t` goes from 0 to 1. */
  intro(w: World, b: Boss, t: number): void;
  /** Movement and animation, every step of the fight. */
  update(w: World, b: Boss, dt: number): void;
  /** The attack sequence. Usually loops until the boss is gone. */
  attack(w: World, b: Boss): Script;
  onPartDown?(w: World, b: Boss, part: BossPart): void;
}

/** Filled by boss.ts, so the helpers below can look up a boss without importing it. */
export const bossRegistry: Partial<Record<BossId, BossDef>> = {};

/**
 * A stronger ship meets a somewhat tougher boss. The square root means upgrades still pay off:
 * four times the damage ends the fight twice as fast, not four times.
 */
const strengthFactor = (w: World): number => clamp(Math.sqrt(estimateDps(w.player) / 250), 0.75, 3);

export const addPart = (
  w: World,
  b: Boss,
  key: string,
  ox: number,
  oz: number,
  r: number,
  hp: number,
  options: { state?: PartState; vital?: boolean } = {},
): BossPart => {
  const scaled = hp * w.difficulty.hp * w.heat.boss * strengthFactor(w);
  const size = BOSS_SIZE[b.kind];
  const part: BossPart = {
    id: w.newId(),
    key,
    ox: ox * size,
    oz: oz * size,
    x: b.x + ox * size,
    y: b.y,
    z: b.z + oz * size,
    px: b.x + ox * size,
    py: b.y,
    pz: b.z + oz * size,
    r: r * size,
    hp: scaled,
    maxHp: scaled,
    state: options.state ?? 'open',
    vital: options.vital ?? true,
    flash: 0,
    burn: 0,
    burnDps: 0,
    focus: 0,
    focusT: 9,
    angle: 0,
    pangle: 0,
    charge: 0,
  };
  b.parts.push(part);
  return part;
};

export const part = (b: Boss, key: string): BossPart => {
  const found = b.parts.find((p) => p.key === key);
  if (!found) throw new Error(`Boss ${b.kind} has no part "${key}"`);
  return found;
};

/** Moves the parts along with the boss body. */
export const placeParts = (b: Boss): void => {
  const turn = b.heading - Math.PI;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  for (const p of b.parts) {
    p.x = b.x + p.ox * c + p.oz * s;
    p.z = b.z - p.ox * s + p.oz * c;
    p.y = b.y;
  }
};

export const updateHp = (b: Boss): void => {
  let hp = 0;
  for (const p of b.parts) if (p.vital) hp += Math.max(0, p.hp);
  b.hp = hp;
};

export const damagePart = (w: World, b: Boss, p: BossPart, dmg: number): void => {
  if (b.state !== 'fight' || p.state !== 'open') return;
  p.hp -= dmg;
  p.flash = 1;
  if (p.hp <= 0) {
    p.hp = 0;
    p.state = 'dead';
    p.charge = 0;
    w.emit({ t: 'bossPartDown', boss: b.kind, key: p.key, x: p.x, z: p.z, r: p.r });
    w.loot.salvage(p.x, p.z, 8);
    if (p.vital) w.score.add(w, 800 * w.score.multiplier);
    bossRegistry[b.kind]?.onPartDown?.(w, b, p);
  }
  updateHp(b);
  if (b.parts.every((q) => !q.vital || q.state === 'dead')) defeat(w, b);
};

/** One clear breath: no shots, no beams, no walls of glass and no current. */
const quiet = (w: World): void => {
  w.clearHostileShots();
  w.glass.left = 0;
  w.stream.left = 0;
};

/** Ends the fight at once, for example when a main part dies while small ones are left. */
export const defeat = (w: World, b: Boss): void => {
  if (b.state !== 'fight') return;
  b.state = 'dying';
  b.stateT = 0;
  b.hp = 0;
  w.bossScript.stopAll();
  quiet(w);
  for (let i = 0; i < w.enemies.count; i++) w.enemies.items[i]!.dead = true;
  const score = w.score.add(w, (bossRegistry[b.kind]?.score ?? 0) * w.score.multiplier);
  w.emit({ t: 'bossDown', boss: b.kind, x: b.x, z: b.z, score });
};

export const setBossPhase = (w: World, b: Boss, phase: number): void => {
  if (b.phase >= phase) return;
  b.phase = phase;
  // Then the harder part starts. Something useful breaks off for it.
  quiet(w);
  w.bossScript.stop('side');
  w.loot.roll(b.x, b.z, 1, true);
  w.emit({ t: 'bossPhase', boss: b.kind, phase });
};
