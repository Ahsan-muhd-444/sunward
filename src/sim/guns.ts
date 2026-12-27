import {
  ARC,
  COMET,
  DRONE,
  GUNS,
  LANCE,
  LIGHTNING,
  MISSILE,
  OVERDRIVE,
  SUPER_LEVEL,
  THUNDERHEAD,
  WINGMAN,
  WINGS,
} from '@/content/weapons';
import { clamp } from '@/core/math';
import { rankOf } from './cards';
import { lightFire } from './fires';
import { nearest, strike } from './targets';
import type { FriendlyShot, Player, PlayerInput, Shot } from './types';
import type { World } from './world';

/** Everything the player's plane fires. */

export interface ShotSpec {
  kind: FriendlyShot;
  x: number;
  z: number;
  heading: number;
  speed: number;
  dmg: number;
  life: number;
  r: number;
  pierce?: number;
  aimed?: boolean;
  burn?: number;
  split?: number;
  /** Things it must not hit. */
  hits?: readonly number[];
}

/** Shots that stop at the first thing they hit, unless a power makes them heavy or lets them jump on. */
const SIMPLE: readonly FriendlyShot[] = ['bolt', 'pellet', 'flame', 'drone'];

export const shoot = (w: World, o: ShotSpec): Shot | null => {
  const s = w.friendly.spawn();
  if (!s) return null;
  s.id = w.newId();
  s.kind = o.kind;
  s.x = s.px = o.x;
  s.z = s.pz = o.z;
  s.y = s.py = 0;
  s.vx = -Math.sin(o.heading) * o.speed;
  s.vz = -Math.cos(o.heading) * o.speed;
  s.heading = s.pheading = o.heading;
  s.dmg = o.dmg;
  s.r = o.r;
  s.age = 0;
  s.life = o.life;
  const simple = SIMPLE.includes(o.kind);
  s.pierce = (o.pierce ?? 0) + (simple ? rankOf(w.player, 'heavy') : 0);
  s.hits.length = 0;
  if (o.hits) s.hits.push(...o.hits);
  s.aimed = o.aimed ?? false;
  s.jumps = simple || o.kind === 'swarm' ? rankOf(w.player, 'ricochet') : 0;
  s.burn = o.burn ?? 0;
  s.split = o.split ?? 0;
  s.turned = false;
  s.target = 0;
  s.grazed = false;
  return s;
};

/** How fast the timers of the guns run. */
export const fireRate = (p: Player): number => p.stats.fireRate * (p.overdriveT > 0 ? OVERDRIVE.fireRate : 1);

/** Missile racks from crates and the ones that stay. */
export const launchers = (p: Player): number => p.missiles + rankOf(p, 'rack');

const launchMissile = (w: World, offsetX: number, heading: number, dmg: number): void => {
  const p = w.player;
  const { life, r } = MISSILE;
  shoot(w, { kind: 'missile', x: p.x + offsetX, z: p.z + 0.2, heading, speed: 20, dmg, life, r });
  w.emit({ t: 'launch', x: p.x + offsetX, z: p.z });
};

/** Lightning from the ship to the nearest target, and on from there. */
const fireArc = (w: World, dmg: number, jumps: number): void => {
  const p = w.player;
  const wild = p.level >= SUPER_LEVEL ? THUNDERHEAD : LIGHTNING;
  const further = rankOf(p, 'ricochet');
  const points = [p.x, p.z - 1.6];
  const skip: number[] = [];
  let reach: number = wild.reach;
  let power = dmg;
  for (let i = 0; i <= jumps + further + rankOf(p, 'heavy'); i++) {
    const x = points[points.length - 2]!;
    const z = points[points.length - 1]!;
    const t = nearest(w, x, z, reach, { skip, front: p.z + 1 });
    if (!t) break;
    skip.push(t.it.id);
    points.push(t.it.x, t.it.z);
    strike(w, t, power, 'arc', t.it.x, t.it.z + t.it.r * 0.6);
    power *= wild.keeps;
    reach = wild.jump + further * 5;
  }
  w.stats.shots++;
  if (skip.length > 0) w.stats.hits++;
  // Nobody there: a short spark that gets lost.
  else points.push(p.x + w.rng.range(-2.5, 2.5), p.z - w.rng.range(6, 9));
  w.emit({ t: 'arc', points, power: p.level });
};

const mainGun = (w: World): void => {
  const p = w.player;
  const { stats } = p;
  const lv = p.level - 1;
  const ready = p.fireT <= 0;
  if (p.weapon === 'lance') {
    p.lance.active = true;
    p.lance.width = LANCE[lv]!.width;
    if (!ready) return;
    // Counted like shots so that accuracy also works for the beam.
    p.fireT += 0.1;
    w.stats.shots++;
    if (p.lance.hitting) w.stats.hits++;
  } else if (p.weapon === 'arc') {
    if (!ready) return;
    const arc = ARC[lv]!;
    p.fireT += arc.interval;
    fireArc(w, arc.dmg * stats.damage, arc.jumps);
  } else {
    const gun = GUNS[p.weapon][lv]!;
    if (gun.rocket > 0 && p.rocketT <= 0) {
      p.rocketT += gun.rocket;
      launchMissile(w, 0, 0, MISSILE.dmg * 0.8 * stats.missileDamage);
    }
    if (!ready) return;
    p.fireT += gun.interval;
    for (const m of gun.muzzles) {
      shoot(w, {
        ...m,
        x: p.x + m.x,
        z: p.z + m.z,
        heading: m.angle,
        dmg: m.dmg * stats.damage,
        burn: (m.burn ?? 0) * stats.damage,
        aimed: true,
      });
      if (m.trail) {
        const { dps, life, r } = COMET;
        const line = { x: p.x, z: p.z + m.z, x2: p.x, z2: -64 };
        lightFire(w, { ...line, r, life, dps: dps * stats.damage, speed: m.speed });
      }
    }
    w.stats.shots += gun.muzzles.length;
  }
  w.emit({ t: 'fire', weapon: p.weapon, level: p.level, x: p.x, z: p.z });
};

const wingGuns = (w: World): void => {
  const p = w.player;
  const guns = WINGS[rankOf(p, 'wings')];
  if (!guns || p.wingT > 0) return;
  p.wingT += guns.interval;
  for (const m of guns.muzzles) {
    shoot(w, { ...m, x: p.x + m.x, z: p.z + m.z, heading: m.angle, dmg: m.dmg * p.stats.damage });
  }
};

/** Where the wingmen fly, seen from the ship. */
export const wingmanSpots = (p: Player): readonly (readonly [x: number, z: number])[] =>
  WINGMAN.spots.slice(0, WINGMAN.count[rankOf(p, 'wingmen')]);

/** Drones that stay. Each of them picks its own target. */
const wingmen = (w: World): void => {
  const p = w.player;
  const spots = wingmanSpots(p);
  if (spots.length === 0 || p.wingmanT > 0) return;
  p.wingmanT += WINGMAN.interval;
  for (const [ox, oz] of spots) {
    const x = p.x + ox;
    const z = p.z + oz - 0.8;
    const t = nearest(w, x, z, WINGMAN.reach, { front: z - 2 });
    const heading = t ? clamp(Math.atan2(x - t.it.x, z - t.it.z), -WINGMAN.turn, WINGMAN.turn) : 0;
    shoot(w, { kind: 'drone', x, z, heading, speed: 84, dmg: WINGMAN.dmg * p.stats.damage, life: 1, r: 0.32 });
    w.emit({ t: 'droneFire', x, z });
  }
};

export const updateDrones = (p: Player, dt: number): void => {
  if (p.drones <= 0) return;
  p.droneT -= dt;
  if (p.droneT > 0) return;
  p.drones--;
  p.droneT = DRONE.time;
};

export const fire = (w: World, input: PlayerInput, dt: number): void => {
  const p = w.player;
  const { stats } = p;
  // Timers may go below zero by one step. The rest counts towards the next shot, so no time is lost.
  const passed = dt * fireRate(p);
  p.fireT = Math.max(p.fireT - passed, -passed);
  p.missileT = Math.max(p.missileT - passed, -passed);
  p.rocketT = Math.max(p.rocketT - passed, -passed);
  p.droneFireT = Math.max(p.droneFireT - passed, -passed);
  p.wingT = Math.max(p.wingT - passed, -passed);
  p.wingmanT = Math.max(p.wingmanT - passed, -passed);
  p.firing = input.fire;
  if (!input.fire) return;

  mainGun(w);
  wingGuns(w);
  wingmen(w);

  const racks = launchers(p);
  if (racks > 0 && p.missileT <= 0) {
    p.missileT += MISSILE.interval[racks - 1]!;
    const side = w.stats.shots % 2 === 0 ? 1 : -1;
    launchMissile(w, side * 1.5, -side * 0.75, MISSILE.dmg * stats.missileDamage);
  }

  if (p.drones > 0 && p.droneFireT <= 0) {
    p.droneFireT += DRONE.interval;
    for (let i = 0; i < p.drones; i++) {
      const side = i === 0 ? -1 : 1;
      const x = p.x + side * DRONE.offsetX;
      const z = p.z + DRONE.offsetZ - 0.8;
      shoot(w, { kind: 'drone', x, z, heading: 0, speed: 84, dmg: DRONE.dmg * stats.damage, life: 1, r: 0.3 });
      w.emit({ t: 'droneFire', x, z });
    }
  }
};
