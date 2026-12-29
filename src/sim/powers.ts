import { clamp, damp, TAU } from '@/core/math';
import { rankOf } from './cards';
import { splash } from './damage';
import { lightFire } from './fires';
import { shoot } from './guns';
import { distanceTo, nearest, scorch, strike, targetsOf } from './targets';
import type { Enemy, Fire, Player, PowerId } from './types';
import type { World } from './world';

/**
 * What the powers of the plane do, beyond plain numbers. In all tables the first entry belongs to rank 0, the
 * plane that does not have the power.
 */
type Table = readonly [number, number, number, number];

/** How much harder hits get at the end of a long Focus. */
export const FOCUS: Table = [0, 0.5, 0.85, 1.25];
/** Seconds on one target until Focus is as strong as it gets, and until it is gone. */
const FOCUS_TIME = { grow: 1.7, hold: 0.35, fade: 0.8 };

export const MOON = { distance: 3.5, r: 0.85, turn: 3.1, dmg: 40, pause: 0.8, again: 0.28 } as const;
export const STORM = { every: [0, 2.4, 1.7, 1.1], ships: [0, 2, 3, 5], dmg: [0, 34, 40, 48], reach: 44 } as const;
const SHATTER = { pieces: [0, 5, 8, 12], dmg: 22, reach: 24 } as const;
const NANITES: Table = [0, 1.3, 2.6, 3.9];
const MIRROR = { reach: [0, 6, 8.5, 13], dmg: 26 } as const;
const PHASE = { dps: [0, 90, 140, 190], life: [0, 1.6, 1.8, 3], r: 1.7 } as const;
const HEART = { hull: [0, 0.35, 0.5, 0.7], again: [0, Infinity, 75, 45], blast: 11, dmg: 170 } as const;
const REFLEX = { time: [0, 0.45, 0.7, 1], pause: 2.2 } as const;

export const HOLE = {
  time: [0, 3.2, 4, 5],
  reach: [0, 15, 18, 23],
  core: [0, 3.2, 4, 5],
  dps: [0, 150, 220, 320],
} as const;
export const RAY = { time: [0, 2.6, 3.2, 4], dps: [0, 700, 1000, 1400], width: 5 } as const;
export const STASIS: Table = [0, 3, 4, 5];
/** Never quite zero, because some movements are divided by the time that has passed. */
export const STILL = 0.004;

/** What ramming does per second while the ship is made of light. */
export const STAR = { time: 7, dps: 3600, boss: 900 } as const;

const rank = (w: World, id: PowerId): number => rankOf(w.player, id);

// ---------------------------------------------------------------- friends

/** Where moon number `i` is. */
export const moonSpot = (p: Player, i: number, turned: number): { x: number; z: number } => {
  const a = turned + (i / Math.max(1, rankOf(p, 'moons'))) * TAU;
  return { x: Math.cos(a) * MOON.distance, z: Math.sin(a) * MOON.distance };
};

const updateMoons = (w: World, dt: number): void => {
  const p = w.player;
  const count = rank(w, 'moons');
  p.pmoonA = p.moonA;
  p.moonA += MOON.turn * dt;
  if (count === 0 || !p.alive) return;
  const { hostile } = w;
  const targets = targetsOf(w);
  for (let i = 0; i < count; i++) {
    const moon = p.moons[i]!;
    moon.hitT = Math.max(0, moon.hitT - dt);
    moon.restT = Math.max(0, moon.restT - dt);
    const spot = moonSpot(p, i, p.moonA);
    const x = p.x + spot.x;
    const z = p.z + spot.z;
    if (moon.hitT <= 0) {
      const t = targets.find((it) => distanceTo(it, x, z) < MOON.r);
      if (t) {
        moon.hitT = MOON.again;
        strike(w, t, MOON.dmg * p.stats.damage, 'missile', x, z);
      }
    }
    for (let j = hostile.count - 1; j >= 0 && moon.restT <= 0; j--) {
      const s = hostile.items[j]!;
      if (Math.hypot(s.x - x, s.z - z) > s.r + MOON.r) continue;
      moon.restT = MOON.pause;
      w.emit({ t: 'eaten', x: s.x, z: s.z });
      hostile.free(j);
    }
  }
};

/** Lightning from ship to ship, starting at the plane. */
const updateStorm = (w: World, dt: number): void => {
  const p = w.player;
  const r = rank(w, 'storm');
  if (r === 0 || !p.alive || w.phase !== 'fight') return;
  p.stormT = Math.max(0, p.stormT - dt);
  if (p.stormT > 0) return;
  const list = targetsOf(w, false)
    .map((t) => ({ t, d: distanceTo(t, p.x, p.z) }))
    .filter(({ t, d }) => d < STORM.reach && t.it.z < p.z + 2)
    .sort((a, b) => a.d - b.d)
    .slice(0, STORM.ships[r]);
  if (list.length === 0) return;
  p.stormT = STORM.every[r]!;
  const points = [p.x, p.z];
  for (const { t } of list) {
    points.push(t.it.x, t.it.z);
    strike(w, t, STORM.dmg[r]! * p.stats.damage, 'arc', t.it.x, t.it.z + t.it.r * 0.6);
  }
  w.emit({ t: 'arc', points, power: 3 + r });
};

// ---------------------------------------------------------------- guns

/** Focus grows while the hits keep coming, and fades when they stop. */
const updateFocus = (w: World, dt: number): void => {
  if (rank(w, 'focus') === 0) return;
  for (const t of targetsOf(w, false)) {
    if (t.kind === 'rock') continue;
    const { it } = t;
    it.focusT += dt;
    it.focus = clamp(it.focus + (it.focusT < FOCUS_TIME.hold ? dt / FOCUS_TIME.grow : -dt / FOCUS_TIME.fade), 0, 1);
  }
};

const splinter = (w: World, x: number, z: number, heading: number, dmg: number, hits: number[], jumps = 0): void => {
  const s = shoot(w, { kind: 'splinter', x, z, heading, speed: 64, dmg, life: 0.5, r: 0.36, hits });
  if (s) s.jumps = jumps;
};

/** A hit jumps on: from here to the nearest thing that has not been hit yet. */
export const spill = (w: World, x: number, z: number, from: readonly number[], dmg: number): void => {
  const r = rank(w, 'ricochet');
  if (r === 0) return;
  const t = nearest(w, x, z, 18, { skip: from });
  if (t) splinter(w, x, z, Math.atan2(x - t.it.x, z - t.it.z), dmg, [...from], r - 1);
};

/** Called for every ship that is destroyed. */
export const afterKill = (w: World, e: Enemy): void => {
  if (e.kind === 'mine') return;
  const p = w.player;
  if (p.alive) p.hull = Math.min(p.stats.hull, p.hull + NANITES[rank(w, 'nanites')]!);
  const pieces = SHATTER.pieces[rank(w, 'shatter')]!;
  // A whole squad can go up at once. There has to be room for the guns as well.
  if (pieces === 0 || w.friendly.count > w.friendly.capacity * 0.55) return;
  const near = targetsOf(w)
    .filter((t) => t.it.id !== e.id && distanceTo(t, e.x, e.z) < SHATTER.reach)
    .sort((a, b) => distanceTo(a, e.x, e.z) - distanceTo(b, e.x, e.z));
  const start = w.rng.range(0, TAU);
  for (let i = 0; i < pieces; i++) {
    const t = i % 2 === 0 ? near[i / 2] : undefined;
    const heading = t ? Math.atan2(e.x - t.it.x, e.z - t.it.z) : start + (i / pieces) * TAU;
    splinter(w, e.x, e.z, heading, SHATTER.dmg * p.stats.damage, [e.id]);
  }
};

// ---------------------------------------------------------------- guard

/** The shield took a whole hit: everything close by flies back. */
const reflect = (w: World): void => {
  const p = w.player;
  const reach = MIRROR.reach[rank(w, 'mirror')]!;
  const { hostile } = w;
  let count = 0;
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    if (Math.hypot(s.x - p.x, s.z - p.z) > reach) continue;
    hostile.free(i);
    count++;
    const t = nearest(w, s.x, s.z, 60, { front: s.z, rocks: false });
    const heading = t ? Math.atan2(s.x - t.it.x, s.z - t.it.z) : s.heading + Math.PI;
    const spec = { kind: 'splinter' as const, x: s.x, z: s.z, heading, speed: 70, life: 1, r: 0.4 };
    shoot(w, { ...spec, dmg: MIRROR.dmg * p.stats.damage });
  }
  if (count > 0) w.emit({ t: 'mirror', x: p.x, z: p.z, r: reach });
};

/** A line of fire from where a dash begins. It grows with the ship. */
export const dashFire = (w: World): Fire | null => {
  const r = rank(w, 'phase');
  const { x, z, stats } = w.player;
  if (r === 0) return null;
  const [dps, life] = [PHASE.dps[r]! * stats.damage, PHASE.life[r]!];
  return lightFire(w, { x, z, x2: x, z2: z, r: PHASE.r, life, dps, speed: 999, eats: true });
};

/** The ship should be lost. True when the second heart takes over. */
export const secondHeart = (w: World): boolean => {
  const p = w.player;
  const r = rank(w, 'rebirth');
  if (r === 0 || p.heartT > 0) return false;
  p.heartT = HEART.again[r]!;
  p.hull = p.stats.hull * HEART.hull[r]!;
  p.invuln = 2.2;
  p.sinceHit = 99;
  w.pending.blast = true;
  return true;
};

const heartBlast = (w: World): void => {
  const { player: p, hostile } = w;
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    if (Math.hypot(s.x - p.x, s.z - p.z) < HEART.blast + 6) hostile.free(i);
  }
  splash(w, p.x, p.z, HEART.blast, HEART.dmg * p.stats.damage);
  w.emit({ t: 'rebirth', x: p.x, z: p.z });
};

/** After a hit there is room to breathe. */
const clearAround = (w: World, reach: number): void => {
  const { player: p, hostile } = w;
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    if (Math.hypot(s.x - p.x, s.z - p.z) < reach) hostile.free(i);
  }
};

/** Answers to a hit. They clear shots away, so they have to wait until all shots have been looked at. */
export const answerHits = (w: World): void => {
  const { pending } = w;
  if (pending.mirror && rank(w, 'mirror') > 0) reflect(w);
  if (pending.blast) heartBlast(w);
  if (pending.mercy > 0) clearAround(w, pending.mercy);
  pending.mirror = pending.blast = false;
  pending.mercy = 0;
};

export const nearMiss = (w: World): void => {
  const r = rank(w, 'reflex');
  if (r === 0 || w.reflexT > 0) return;
  w.reflexT = REFLEX.pause;
  w.slowT = REFLEX.time[r]!;
  w.emit({ t: 'reflex' });
};

// ---------------------------------------------------------------- sun

/** True while one of the sun powers is still at work. */
export const sunActive = (w: World): boolean => w.novaWave.active || w.hole.left > 0 || w.ray.left > 0 || w.stillT > 0;

/** The plain wave of light, whatever sun is on board. */
export const releaseNova = (w: World): void => {
  const p = w.player;
  const n = w.novaWave;
  p.invuln = Math.max(p.invuln, 1.3);
  n.active = true;
  n.x = p.x;
  n.z = p.z;
  n.r = n.pr = 0;
  n.hit.clear();
  n.swept = 0;
};

/** What the Nova key does. `free` is the wave that comes with an overcharged Overdrive. */
export const useSun = (w: World, free = false): void => {
  const p = w.player;
  const sun = free ? 'nova' : p.sun;
  const r = sun === 'nova' ? 0 : rank(w, sun);
  if (sun === 'nova') releaseNova(w);
  else p.invuln = Math.max(p.invuln, 0.8);
  if (sun === 'hole') {
    const { hole } = w;
    hole.x = clamp(p.x, -15, 15);
    hole.z = clamp(p.z - 15, -32, -8);
    hole.left = hole.life = HOLE.time[r]!;
    hole.reach = HOLE.reach[r]!;
    hole.core = HOLE.core[r]!;
    hole.dps = HOLE.dps[r]! * p.stats.novaDamage;
  }
  if (sun === 'sunray') {
    w.ray.left = w.ray.life = RAY.time[r]!;
    w.ray.dps = RAY.dps[r]! * p.stats.novaDamage;
  }
  if (sun === 'stasis') w.stillT = STASIS[r]!;
  w.emit({ t: 'nova', sun, x: p.x, z: p.z });
};

const updateHole = (w: World, dt: number): void => {
  const { hole, hostile, rocks } = w;
  if (hole.left <= 0) return;
  hole.left = Math.max(0, hole.left - dt);
  const pull = (it: { x: number; z: number; vx: number; vz: number }, speed: number, rate: number): number => {
    const dx = hole.x - it.x;
    const dz = hole.z - it.z;
    const d = Math.hypot(dx, dz);
    if (d > hole.reach || d < 0.01) return d;
    it.vx = damp(it.vx, (dx / d) * speed, rate, dt);
    it.vz = damp(it.vz, (dz / d) * speed, rate, dt);
    return d;
  };
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    if (pull(s, 30, 5) > hole.core) continue;
    w.score.add(w, 5);
    hostile.free(i);
  }
  for (let i = 0; i < rocks.count; i++) pull(rocks.items[i]!, 16, 2.5);
  for (const t of targetsOf(w)) {
    if (distanceTo(t, hole.x, hole.z) < hole.core) scorch(w, t, hole.dps * dt);
  }
};

/** Moves a ship out of its own way, towards the hole, and lets it find back afterwards. */
export const tug = (w: World, e: Enemy, dt: number): void => {
  const { hole } = w;
  const near = hole.left > 0 && Math.hypot(hole.x - e.x - e.tugX, hole.z - e.z - e.tugZ) < hole.reach;
  // Big ships are heavy.
  const rate = near ? clamp(2.6 / e.r, 0.35, 2.2) : 2.2;
  e.tugX = damp(e.tugX, near ? hole.x - e.x : 0, rate, dt);
  e.tugZ = damp(e.tugZ, near ? hole.z - e.z : 0, rate, dt);
  if (!near && Math.abs(e.tugX) + Math.abs(e.tugZ) < 0.01) e.tugX = e.tugZ = 0;
};

const updateRay = (w: World, dt: number): void => {
  const { ray, player: p, hostile } = w;
  if (ray.left <= 0) return;
  ray.left = p.alive ? Math.max(0, ray.left - dt) : 0;
  const half = RAY.width / 2;
  const quiet = Math.floor(w.time * 15) === Math.floor((w.time - dt) * 15);
  for (const t of targetsOf(w)) {
    const { x, z, r } = t.it;
    if (z > p.z || Math.abs(x - p.x) > r + half) continue;
    strike(w, t, ray.dps * dt, 'lance', clamp(p.x, x - r, x + r), z + r * 0.7, { quiet });
  }
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    if (s.z < p.z && Math.abs(s.x - p.x) < half + s.r) hostile.free(i);
  }
};

/** While somebody new is introduced. */
const MEETING = 0.1;

/** How fast time runs for the enemy. */
export const enemyTime = (w: World, slow: number): number => {
  if (w.stillT > 0 || (w.lesson?.still && !w.lesson.done)) return 0;
  if (w.meeting) return MEETING;
  return w.player.overdriveT > 0 || w.slowT > 0 ? slow : 1;
};

/** Everything that happens by itself, once per step. */
export const updatePowers = (w: World, dt: number): void => {
  const p = w.player;
  p.heartT = Math.max(0, p.heartT - dt);
  if (!w.offer) p.starT = Math.max(0, p.starT - dt);
  w.reflexT = Math.max(0, w.reflexT - dt);
  w.slowT = Math.max(0, w.slowT - dt);
  w.stillT = Math.max(0, w.stillT - dt);
  updateFocus(w, dt);
  updateMoons(w, dt);
  updateStorm(w, dt);
  updateHole(w, dt);
  updateRay(w, dt);
};
