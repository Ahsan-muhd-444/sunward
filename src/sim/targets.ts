import { BURN, BURN_TIME } from '@/content/weapons';
import { damagePart } from './bossKit';
import { rankOf } from './cards';
import { HIT_HEIGHT } from './config';
import { breakRock, damageEnemy, damageRock, killEnemy } from './damage';
import type { SimEvent } from './events';
import { FOCUS } from './powers';
import type { BossPart, Enemy, Rock } from './types';
import type { World } from './world';

/** Anything the player can hurt. All three have an id, a place and a size. */
export type Target = { kind: 'enemy'; it: Enemy } | { kind: 'rock'; it: Rock } | { kind: 'part'; it: BossPart };
export type HitShot = Extract<SimEvent, { t: 'hit' }>['shot'];

/** Everything on the field that can be hurt right now. */
export const targetsOf = (w: World, rocks = true): Target[] => {
  const list: Target[] = [];
  const inView = (it: { x: number; z: number }): boolean => it.z > -60 && Math.abs(it.x) < 27;
  for (let i = 0; i < w.enemies.count; i++) {
    const it = w.enemies.items[i]!;
    if (!it.dead && Math.abs(it.y) <= HIT_HEIGHT && inView(it)) list.push({ kind: 'enemy', it });
  }
  if (rocks)
    for (let i = 0; i < w.rocks.count; i++) {
      const it = w.rocks.items[i]!;
      if (it.hp > 0 && inView(it)) list.push({ kind: 'rock', it });
    }
  if (w.boss?.state === 'fight')
    for (const it of w.boss.parts) if (it.state === 'open' && Math.abs(it.y) <= 3) list.push({ kind: 'part', it });
  return list;
};

/** Distance to the surface of a target. */
export const distanceTo = (t: Target, x: number, z: number): number => Math.hypot(t.it.x - x, t.it.z - z) - t.it.r;

/** The closest target within reach. Rocks and mines only when no ship is about as near. */
export const nearest = (
  w: World,
  x: number,
  z: number,
  reach: number,
  o: { skip?: readonly number[]; front?: number; rocks?: boolean } = {},
): Target | null => {
  let best = Infinity;
  let found: Target | null = null;
  for (const t of targetsOf(w, o.rocks ?? true)) {
    if (o.skip?.includes(t.it.id) || (o.front !== undefined && t.it.z > o.front)) continue;
    const d = distanceTo(t, x, z);
    if (d > reach) continue;
    const cost = d + (t.kind === 'rock' || (t.kind === 'enemy' && t.it.kind === 'mine') ? 7 : 0);
    if (cost < best) {
      best = cost;
      found = t;
    }
  }
  return found;
};

export const ignite = (t: Target, dps: number): void => {
  if (t.kind === 'rock' || (t.kind === 'enemy' && t.it.shield > 0)) return;
  t.it.burn = BURN_TIME;
  t.it.burnDps = Math.max(t.it.burnDps, dps);
};

/** A hit from one of the player's own weapons, with everything that comes along with it. */
export const strike = (
  w: World,
  t: Target,
  dmg: number,
  shot: HitShot,
  x: number,
  z: number,
  o: { quiet?: boolean; burn?: number } = {},
): void => {
  const p = w.player;
  const heat = Math.max(o.burn ?? 0, BURN[rankOf(p, 'burn')]! * p.stats.damage);
  if (heat > 0) ignite(t, heat);
  if (t.kind !== 'rock') {
    dmg *= 1 + FOCUS[rankOf(p, 'focus') as 0] * t.it.focus;
    t.it.focusT = 0;
  }
  if (t.kind === 'enemy') damageEnemy(w, t.it, dmg, shot, x, z, o.quiet);
  else if (t.kind === 'rock') damageRock(w, t.it, dmg, shot, x, z, o.quiet);
  else {
    if (!o.quiet) w.emit({ t: 'hit', surface: 'hull', shot, x, y: 0, z });
    if (w.boss) damagePart(w, w.boss, t.it, dmg);
  }
};

/** Damage that goes on all the time, like fire. No sparks, and hardly a flash. */
export const scorch = (w: World, t: Target, dmg: number): void => {
  const glow = 0.3;
  if (t.kind === 'part') {
    const { flash } = t.it;
    if (w.boss) damagePart(w, w.boss, t.it, dmg);
    t.it.flash = Math.max(flash, glow);
    return;
  }
  t.it.flash = Math.max(t.it.flash, glow);
  if (t.kind === 'rock') {
    if (t.it.hp <= 0) return;
    t.it.hp -= dmg;
    if (t.it.hp <= 0) breakRock(w, t.it);
    return;
  }
  const e = t.it;
  if (e.dead) return;
  if (e.shield > 0) {
    e.shield -= dmg;
    if (e.shield > 0) return;
    e.shield = 0;
    e.shieldDown = 5.5;
    w.emit({ t: 'shieldBreak', x: e.x, z: e.z, r: e.r });
    return;
  }
  e.hp -= dmg;
  if (e.hp <= 0) killEnemy(w, e);
};
