import {
  angleDelta,
  clamp,
  clamp01,
  damp,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  smoothstep,
  TAU,
  turnTowards,
} from '@/core/math';
import { FIRE } from '@/content/enemies';
import { samplePath } from '@/content/paths';
import { ARENA, STEP } from './config';
import { killEnemy, lightMines, MINE_LIT } from './damage';
import { warning } from './heat';
import { tug } from './powers';
import type { Enemy, EnemyId, HostileShot } from './types';
import type { World } from './world';

/** A Dart takes aim, locks its course and rushes a moment later. That moment belongs to the player. */
export const DART_LOCK = 0.42;
export const DART_RUSH = 0.72;

/** A Pod sinks at this speed, and opens when it is this close to the ship. It swells for a moment before. */
const POD = { sink: 6.5, opens: -11.5, swell: 0.6 } as const;

/**
 * From these sectors on, the same ships fire more. They have seen how the plane flies.
 * `MITE` lists the sectors in which one more shot is added.
 */
const VETERAN = { dart: 2, hornet: 5, weaver: 5, bulwark: 6 } as const;
const MITE = [3, 7] as const;

/** A mine feels a ship this far away and drifts towards it, but never this fast. */
const MINE = { feels: 13, drift: 5.5 } as const;

const here = { x: 0, y: 0, z: 0 };
const ahead = { x: 0, y: 0, z: 0 };

const tempo = (w: World, e: Enemy): number => w.tempo * (e.elite ? 1.25 : 1);

const shoot = (
  w: World,
  e: Enemy,
  kind: HostileShot,
  heading: number,
  speed: number,
  dmg: number = FIRE.shot,
  r = 0.42,
): void => {
  const nose = e.r * 0.8;
  w.shootHostile(kind, e.x - Math.sin(heading) * nose, e.z - Math.cos(heading) * nose, heading, speed, dmg, r);
};

/** Shots side by side, `gap` radians between two of them. */
const spray = (
  w: World,
  e: Enemy,
  kind: HostileShot,
  heading: number,
  count: number,
  gap: number,
  speed: number,
  dmg?: number,
  r?: number,
): void => {
  for (let i = 0; i < count; i++) shoot(w, e, kind, heading + (i - (count - 1) / 2) * gap, speed, dmg, r);
};

/** The same all around, starting somewhere at random. */
const burstAround = (
  w: World,
  e: Enemy,
  kind: HostileShot,
  count: number,
  speed: number,
  dmg?: number,
  r?: number,
): void => {
  const start = w.rng.next();
  for (let i = 0; i < count; i++) shoot(w, e, kind, ((i + start) / count) * TAU, speed, dmg, r);
};

const muzzle = (w: World, e: Enemy, kind: HostileShot, size = 1): void =>
  w.emit({ t: 'enemyFire', kind, x: e.x - Math.sin(e.heading) * e.r, z: e.z - Math.cos(e.heading) * e.r, size });

const canFire = (w: World, e: Enemy): boolean =>
  w.player.alive && Math.abs(e.y) < 1 && e.z > -56 && e.z < w.player.z - 5 && Math.abs(e.x) < 25;

const facePlayer = (w: World, e: Enemy, rate: number, dt: number): void => {
  const before = e.heading;
  e.heading = turnTowards(e.heading, e.heading + angleDelta(e.heading, w.aim(e.x, e.z)), rate * dt);
  e.bank = damp(e.bank, clamp((e.heading - before) / dt, -1, 1) * 0.35 - clamp(e.vx * 0.03, -0.5, 0.5), 6, dt);
};

/** Glides from the spawn point to its station. Returns true on arrival. */
const flyIn = (e: Enemy, time: number): boolean => {
  const t = clamp01(e.age / time);
  const k = easeOutCubic(t);
  const x = lerp(e.sx, e.hx, k);
  const z = lerp(e.sz, e.hz, k);
  e.y = lerp(e.sy, 0, easeInOutCubic(clamp01(t * 1.25)));
  e.x = x;
  e.z = z;
  return t >= 1;
};

/** Pulls up and away over the player's head. */
const flyAway = (e: Enemy, dt: number): void => {
  e.timer += dt;
  const v = 8 + e.timer * 34;
  e.x += Math.sign(e.x || 1) * v * 0.5 * dt;
  e.z -= v * dt;
  e.y += v * 0.55 * dt;
  e.heading = turnTowards(e.heading, e.heading + angleDelta(e.heading, 0), 3 * dt);
};

const followPath = (e: Enemy, dt: number): boolean => {
  const path = e.path!;
  e.dist += e.speed * dt;
  samplePath(path, e.dist, here);
  samplePath(path, e.dist + 1.5, ahead);
  e.x = here.x * e.mirror + e.offX;
  e.y = here.y;
  e.z = here.z + e.offZ;
  const dx = (ahead.x - here.x) * e.mirror;
  const dz = ahead.z - here.z;
  if (dx * dx + dz * dz > 1e-6) {
    const turn = angleDelta(e.heading, Math.atan2(-dx, -dz));
    if (e.age < 0.05) {
      e.heading += turn;
      e.pheading = e.heading;
    } else {
      const step = turn * (1 - Math.exp(-14 * dt));
      e.heading += step;
      e.bank = damp(e.bank, clamp((step / dt) * 0.42, -1.15, 1.15), 7, dt);
    }
  }
  return e.dist < path.length;
};

/** Chases the ship, faster and faster. `t` is the time since the chase began. */
const hunt = (w: World, e: Enemy, t: number, dt: number): void => {
  e.y = damp(e.y, 0, 4, dt);
  if (t > 0.5 && e.z < w.player.z - 4 && w.player.alive) facePlayer(w, e, 2.4, dt);
  const v = lerp(9, 21, clamp01((t - 0.3) * 0.9)) * w.heat.speed;
  e.x -= Math.sin(e.heading) * v * dt;
  e.z -= Math.cos(e.heading) * v * dt;
};

const alive = (w: World, id: number): Enemy | null => {
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.items[i]!;
    if (e.id === id) return e.dead ? null : e;
  }
  return null;
};

/** Which way a Prism turns, how far, and how much of it is left when it has passed the ship. */
const PRISM_EXTRA = 0.3;
/** Turning beams have to stay slower than the slowest ship, however late in the war it is. */
const PRISM_FASTEST = 0.5;

/** Mines do not wait for a ship to come by. They want to be where it is. */
const feelShip = (w: World, e: Enemy, dt: number): void => {
  const p = w.player;
  if (!p.alive || e.y !== 0) return;
  const dx = p.x - e.x;
  const dz = p.z - e.z;
  const d = Math.hypot(dx, dz);
  if (d > MINE.feels || d < 0.1) return;
  e.vx = damp(e.vx, (dx / d) * MINE.drift, 1.6, dt);
  e.vz = damp(e.vz, (dz / d) * MINE.drift, 1.6, dt);
};

type Behaviour = (w: World, e: Enemy, dt: number) => void;

const BEHAVIOUR: Record<EnemyId, Behaviour> = {
  mite(w, e, dt) {
    if (e.path) {
      if (!followPath(e, dt)) e.dead = true;
      if (e.a > 0) {
        e.fireT -= dt * tempo(w, e);
        if (e.fireT <= 0 && canFire(w, e)) {
          e.fireT = 1.3 + w.rng.next() * 0.8;
          const count = MITE.reduce((n, from) => n + Number(w.heat.level >= from), 1);
          spray(w, e, 'orb', w.aim(e.x, e.z, 0.1), count, 0.12, 16.5, FIRE.shot, 0.38);
          muzzle(w, e, 'orb', 0.7);
        }
      }
      return;
    }
    // No path: a hunter from a Brood. Fans out first, then dives at the player.
    hunt(w, e, e.age, dt);
  },

  dart(w, e, dt) {
    switch (e.state) {
      case 0:
        if (flyIn(e, 0.85)) {
          e.state = 1;
          // The ones from a Hydra wait for their turn.
          e.timer = -e.b;
        }
        facePlayer(w, e, 5, dt);
        break;
      case 1: {
        // Aims for a moment, then locks its course so the player has a chance to dodge.
        e.timer += dt * tempo(w, e);
        e.charge = clamp01(e.timer / DART_RUSH);
        if (e.timer < DART_LOCK) facePlayer(w, e, 6.5, dt);
        e.x += Math.sin(e.age * 90) * 0.03 * e.charge;
        if (e.timer >= DART_RUSH) {
          e.state = 2;
          e.speed = 14;
          e.fireT = 0.1;
          w.emit({ t: 'dartRush', x: e.x, z: e.z });
        }
        break;
      }
      default:
        e.charge = damp(e.charge, 0.6, 4, dt);
        e.speed = damp(e.speed, 60, 6, dt);
        e.x -= Math.sin(e.heading) * e.speed * dt;
        e.z -= Math.cos(e.heading) * e.speed * dt;
        // Whoever only steps aside runs into the shards that they leave behind.
        e.fireT -= dt;
        if (w.heat.level >= VETERAN.dart && e.burst < 4 && e.fireT <= 0) {
          e.burst++;
          e.fireT = 0.09;
          for (const side of [-1, 1]) shoot(w, e, 'shard', e.heading + (side * Math.PI) / 2, 6.5, FIRE.light, 0.36);
        }
    }
  },

  hornet(w, e, dt) {
    if (e.state === 0) {
      facePlayer(w, e, 4, dt);
      if (flyIn(e, 1.1)) {
        e.state = 1;
        e.a = e.age;
        e.fireT = 0.15 + w.rng.next() * 0.5;
      }
      return;
    }
    if (e.state === 2) {
      flyAway(e, dt);
      return;
    }
    const t = e.age - e.a;
    e.x = e.hx + Math.sin(t * 0.9 + e.id) * 3.4 - Math.sin(e.id) * 3.4 * Math.exp(-t * 2);
    e.z = e.hz + Math.sin(t * 0.65 + e.id * 2) * 1.4;
    facePlayer(w, e, 3, dt);
    e.fireT -= dt * tempo(w, e);
    e.charge = e.burst > 0 ? 1 : clamp01(1 - e.fireT / 0.4);
    if (e.fireT <= 0 && canFire(w, e)) {
      const h = w.aim(e.x, e.z, 0.16);
      const more = Number(w.heat.level >= VETERAN.hornet);
      if (e.b > 0) {
        // Whoever only ran away from the row of shots now runs into this.
        spray(w, e, 'orb', h, (e.elite ? 7 : 5) + more * 2, 0.2, 15);
        muzzle(w, e, 'orb', 1.4);
        e.b = 0;
        e.fireT = 1.35 + w.rng.next() * 0.4;
      } else {
        if (e.burst <= 0) e.burst = (e.elite ? 5 : 4) + more;
        spray(w, e, 'orb', h, e.elite ? 2 : 1, 0.24, 18.5);
        muzzle(w, e, 'orb');
        e.burst--;
        e.b = e.burst > 0 ? 0 : 1;
        e.fireT = e.burst > 0 ? 0.12 : 1.1 + w.rng.next() * 0.3;
      }
    }
    if (t > 13 && e.burst <= 0) {
      e.state = 2;
      e.timer = 0;
      e.charge = 0;
    }
  },

  weaver(w, e, dt) {
    // A spinning blade that swings from side to side on its way down.
    e.y = damp(e.y, 0, 2.6, dt);
    const swing = e.b || 9;
    e.z += (e.z < -34 ? 24 : 5) * dt;
    e.x = clamp(e.hx, -ARENA.halfW + swing, ARENA.halfW - swing) + Math.sin(e.age * 1.3 + e.a) * swing;
    e.heading += dt * (3.4 + e.charge * 6);
    e.fireT -= dt * tempo(w, e);
    e.charge = clamp01(1 - e.fireT / 0.45);
    if (e.fireT <= 0 && canFire(w, e)) {
      const more = Number(w.heat.level >= VETERAN.weaver);
      if (e.burst++ % 2 === 0)
        spray(w, e, 'shard', w.aim(e.x, e.z), (e.elite ? 7 : 5) + more * 2, 0.27, 14.5, FIRE.light, 0.4);
      else burstAround(w, e, 'shard', (e.elite ? 14 : 10) + more * 4, 10.5, FIRE.light, 0.4);
      muzzle(w, e, 'shard', 1.2);
      e.fireT = 1.3 + w.rng.next() * 0.3;
    }
  },

  sower(w, e, dt) {
    const dir = e.mirror;
    e.x += dir * 8.4 * dt;
    e.z = e.hz + Math.sin(e.age * 1.1) * 2.2;
    e.y = damp(e.y, 0, 2, dt);
    e.heading = damp(e.heading, Math.PI + dir * 1.15, 3, dt);
    e.bank = Math.sin(e.age * 1.1) * 0.16;
    e.fireT -= dt * tempo(w, e);
    e.charge = clamp01(1 - e.fireT / 0.3);
    if (e.fireT <= 0 && Math.abs(e.x) < 18) {
      const mine = w.spawnEnemy('mine', e.x, e.z + 0.6, { vz: 3.4 + w.rng.next() * 1.4, vx: w.rng.range(-1.2, 1.2) });
      if (mine) w.emit({ t: 'enemyFire', kind: 'heavy', x: e.x, z: e.z, size: 0.8 });
      e.fireT = e.elite ? 0.52 : 0.8;
    }
    if (Math.abs(e.x) > 30 && Math.sign(e.x) === dir) e.dead = true;
  },

  mine(w, e, dt) {
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    e.heading += dt * 0.9;
    // The ones on a string come up from the deep. Until then they cannot hit or be hit.
    if (e.y !== 0) e.y = Math.abs(e.y) < 0.02 ? 0 : damp(e.y, 0, 3.2, dt);
    const p = w.player;
    if (e.state === MINE_LIT) {
      e.timer -= dt;
      if (e.timer <= 0) killEnemy(w, e);
      return;
    }
    if (e.state === 0) {
      feelShip(w, e, dt);
      e.charge = 0.25 + 0.25 * Math.sin(e.age * 6);
      if (e.age > 0.7 && Math.abs(e.y) < 1 && p.alive && Math.hypot(p.x - e.x, p.z - e.z) < 5.2) {
        e.state = 1;
        e.timer = 0;
      }
      return;
    }
    e.timer += dt;
    e.charge = 0.5 + 0.5 * Math.sin(e.timer * 60);
    if (e.timer < 0.55) return;
    burstAround(w, e, 'shard', 12, 11.5, FIRE.light, 0.36);
    w.emit({ t: 'mineBlast', x: e.x, z: e.z });
    e.dead = true;
    lightMines(w, e.x, e.z);
  },

  needle(w, e, dt) {
    if (e.state === 0) {
      facePlayer(w, e, 4, dt);
      if (flyIn(e, e.burst > 0 ? 0.9 : 1.1)) {
        e.state = 1;
        e.timer = 0.1;
      }
      return;
    }
    if (e.state === 3) {
      flyAway(e, dt);
      return;
    }
    if (e.state === 1) {
      facePlayer(w, e, 2.6, dt);
      e.timer -= dt;
      if (e.timer > 0) return;
      const warm = warning(1.05, tempo(w, e));
      const id = e.id;
      w.spawnBeam({
        x: e.x,
        z: e.z,
        heading: e.heading,
        width: e.elite ? 1 : 0.7,
        warm,
        live: 0.42,
        dmg: FIRE.beam,
        follow: (b) => {
          if (e.dead || e.id !== id) return false;
          b.heading = e.heading;
          b.x = e.x - Math.sin(e.heading) * 2;
          b.z = e.z - Math.cos(e.heading) * 2;
          return true;
        },
      });
      e.state = 2;
      e.timer = 0;
      e.a = warm;
      return;
    }
    // Tracks the player while the warning line shows, then holds still and fires.
    e.timer += dt;
    e.charge = clamp01(e.timer / e.a);
    if (e.timer < e.a - 0.38) facePlayer(w, e, 0.85, dt);
    if (e.timer > e.a) e.z -= Math.max(0, 1 - (e.timer - e.a) * 4) * 5 * dt;
    if (e.timer > e.a + 0.75) {
      e.charge = 0;
      e.burst++;
      if (e.burst >= 6) {
        e.state = 3;
        e.timer = 0;
      } else {
        // Moves to a new spot for the next shot.
        e.state = 0;
        e.sx = e.x;
        e.sz = e.z;
        e.sy = 0;
        e.age = 0;
        e.hx = clamp(w.player.x + w.rng.range(-9, 9), -17, 17);
      }
    }
  },

  bulwark(w, e, dt) {
    if (e.state === 0) {
      if (flyIn(e, 2.4)) {
        e.state = 1;
        e.timer = 0;
        e.fireT = 0.6;
      }
      facePlayer(w, e, 1.6, dt);
      return;
    }
    e.timer += dt;
    facePlayer(w, e, 1.1, dt);
    const before = e.x;
    e.x += clamp(w.player.x - e.x, -1, 1) * 2.6 * dt;
    e.vx = (e.x - before) / dt;
    if (e.timer > 24) e.z += 6 * dt;
    if (e.shield <= 0) {
      e.shieldDown -= dt;
      if (e.shieldDown <= 0) e.shield = e.shieldMax;
    }
    e.fireT -= dt * tempo(w, e);
    e.charge = clamp01(1 - e.fireT / 0.55);
    if (e.fireT <= 0 && canFire(w, e)) {
      const more = Number(w.heat.level >= VETERAN.bulwark);
      if (e.burst++ % 2 === 0) {
        spray(w, e, 'heavy', e.heading, (e.elite ? 5 : 3) + more * 2, 0.24, 12, FIRE.heavy, 0.72);
        muzzle(w, e, 'heavy', 1.6);
      } else {
        burstAround(w, e, 'orb', (e.elite ? 18 : 12) + more * 4, 10);
        muzzle(w, e, 'orb', 1.4);
      }
      e.fireT = 1.25;
    }
  },

  brood(w, e, dt) {
    if (e.state === 0) {
      if (flyIn(e, 3)) {
        e.state = 1;
        e.fireT = 0.8;
        e.b = 3.2;
        e.timer = 0;
      }
      e.heading = Math.PI;
      return;
    }
    e.timer += dt;
    e.x = e.hx + Math.sin(e.timer * 0.42) * 8;
    e.z = e.hz + Math.sin(e.timer * 0.31) * 2;
    e.bank = damp(e.bank, -Math.cos(e.timer * 0.42) * 0.12, 3, dt);
    e.heading = Math.PI + Math.cos(e.timer * 0.42) * 0.1;
    if (e.timer > 48) {
      e.state = 1;
      e.hz += 7 * dt;
    }
    e.fireT -= dt * tempo(w, e);
    e.b -= dt * tempo(w, e);
    e.charge = Math.max(clamp01(1 - e.fireT / 0.6), clamp01(1 - e.b / 0.5) * 0.7);
    if (e.fireT <= 0) {
      const side = e.burst++ % 2 === 0 ? 1 : -1;
      for (let i = 0; i < 5; i++) {
        w.spawnEnemy('mite', e.x + side * 3.2, e.z + 0.5 + i * 0.4, {
          heading: Math.PI + side * (0.5 + i * 0.3),
          y: -0.6,
        });
      }
      w.emit({ t: 'launch', x: e.x, z: e.z });
      e.fireT = 3.4;
    }
    if (e.b <= 0 && canFire(w, e)) {
      burstAround(w, e, 'orb', 20, 11);
      muzzle(w, e, 'orb', 2);
      e.b = 2.6;
    }
  },

  hound(w, e, dt) {
    // Circles its prey. After every pair of shots it is already on its way to another place.
    if (e.state === 3) {
      flyAway(e, dt);
      return;
    }
    if (e.state === 0) {
      const before = e.x;
      const there = flyIn(e, e.burst > 0 ? 1 : 1.15);
      e.vx = (e.x - before) / dt;
      facePlayer(w, e, 5, dt);
      if (!there) return;
      e.state = 1;
      e.vx = 0;
      e.timer = e.burst > 0 ? 0.85 : 0.5;
      return;
    }
    facePlayer(w, e, 5, dt);
    e.timer -= dt * tempo(w, e);
    if (e.state === 1) {
      e.charge = clamp01(1 - e.timer / 0.7);
      if (e.timer > 0 || !canFire(w, e)) return;
      // They leave to the sides and come back in a curve, so running straight away is the worst idea.
      const count = e.elite ? 2 : 1;
      for (let i = 0; i < count; i++)
        for (const side of [-1, 1]) shoot(w, e, 'seeker', e.heading + side * (0.75 + i * 0.5), 13.5, FIRE.shot, 0.5);
      muzzle(w, e, 'seeker', 1.3);
      e.charge = 0;
      e.burst++;
      e.state = 2;
      e.timer = 0.75;
      return;
    }
    if (e.timer > 0) return;
    if (e.burst >= 7) {
      e.state = 3;
      e.timer = 0;
      return;
    }
    e.state = 0;
    e.age = 0;
    e.sx = e.x;
    e.sy = 0;
    e.sz = e.z;
    e.hx = clamp(e.x - Math.sign(e.x || 1) * w.rng.range(9, 24), -17, 17);
    e.hz = clamp(e.z + w.rng.range(-7, 7), -38, -22);
  },

  lash(w, e, dt) {
    const mate = alive(w, Math.round(e.a));
    if (!mate) {
      // Alone it has nothing left to do but ram.
      e.timer += dt;
      e.charge = damp(e.charge, 1, 5, dt);
      hunt(w, e, e.timer + 0.3, dt);
      return;
    }
    // The first one of a pair knows the way: down the screen, towards the ship, and always turning.
    const lead = e.mirror === 1 ? e : mate;
    if (e === lead) {
      e.hz += (e.hz < -31 ? 25 : 4.4) * w.heat.speed * dt;
      const room = ARENA.halfW + 2 - e.b;
      e.hx = clamp(e.hx + clamp(w.player.x - e.hx, -1, 1) * 3.4 * dt, -room, room);
      e.offX += (e.dist || 1) * 0.95 * w.heat.speed * dt;
      if (e.state === 0 && e.hz > -40) {
        e.state = 1;
        join(w, e, mate);
      }
    }
    const reach = lead.b * smoothstep(0, 1.4, e.age);
    e.x = lead.hx + Math.cos(lead.offX) * reach * e.mirror;
    e.z = lead.hz + Math.sin(lead.offX) * reach * e.mirror;
    e.y = damp(e.y, 0, 3.4, dt);
    e.charge = damp(e.charge, lead.state === 1 ? 0.8 : 0, 3, dt);
    // The nose points along the circle.
    e.heading =
      Math.atan2(Math.sin(lead.offX) * e.mirror, -Math.cos(lead.offX) * e.mirror) + (lead.dist < 0 ? Math.PI : 0);
    e.bank = 0.4 * (lead.dist || 1);
  },

  prism(w, e, dt) {
    const beams = 3;
    const gap = TAU / beams;
    if (e.state === 0) {
      e.heading += 0.9 * dt;
      if (flyIn(e, 1.5)) {
        e.state = 1;
        e.timer = 0.4;
      }
      return;
    }
    if (e.state === 4) {
      e.heading += 2 * dt;
      flyAway(e, dt);
      return;
    }
    if (e.state === 1) {
      // Turns until the ship is in the middle between two beams.
      const want = e.heading + angleDelta(0, ((w.aim(e.x, e.z) + gap / 2 - e.heading) / gap) * TAU) / beams;
      e.heading = damp(e.heading, want, 9, dt);
      e.timer -= dt * tempo(w, e);
      // It never fires before it has finished turning, or there would be no way out on one side.
      if (e.timer > 0 || !canFire(w, e) || Math.abs(want - e.heading) > 0.08) return;
      if (e.burst >= 6) {
        e.state = 4;
        e.timer = 0;
        return;
      }
      // Back the way it came, unless the ship has no room on that side.
      const side = Math.sign(e.a) || w.rng.sign();
      e.a = Math.abs(w.player.x) > 5 ? Math.sign(w.player.x) * -1 : -side;
      const warm = warning(1.15, tempo(w, e));
      const rate = Math.min(PRISM_FASTEST, 0.42 * w.heat.speed) * (e.elite ? 1.2 : 1);
      const live = (gap / 2 + PRISM_EXTRA) / rate;
      const id = e.id;
      for (let i = 0; i < beams; i++) {
        w.spawnBeam({
          x: e.x,
          z: e.z,
          heading: e.heading + i * gap,
          width: e.elite ? 1.5 : 1,
          warm,
          live,
          follow: (b) => {
            if (e.dead || e.id !== id) return false;
            b.heading = e.heading + i * gap;
            b.x = e.x - Math.sin(b.heading) * 1.6;
            b.z = e.z - Math.cos(b.heading) * 1.6;
            return true;
          },
        });
      }
      e.burst++;
      e.state = 2;
      e.timer = 0;
      e.b = warm;
      e.speed = rate;
      e.dist = live;
      return;
    }
    e.timer += dt;
    e.charge = clamp01(e.timer / e.b);
    const t = e.timer - e.b;
    if (t <= 0) return;
    if (t < e.dist) {
      e.heading += e.a * e.speed * dt;
      return;
    }
    if (t < e.dist + 0.25) return;
    e.charge = 0;
    e.state = 1;
    e.timer = 0.9;
  },

  hydra(w, e, dt) {
    if (e.state === 0) {
      facePlayer(w, e, 2, dt);
      if (flyIn(e, 2.2)) {
        e.state = 1;
        e.timer = 0;
        e.fireT = 0.7;
      }
      return;
    }
    e.timer += dt;
    const before = e.x;
    e.x = e.hx + Math.sin(e.timer * 0.5) * 3.2;
    e.vx = (e.x - before) / dt;
    if (e.timer > 24) e.hz += 6 * dt;
    e.z = e.hz + Math.sin(e.timer * 0.8) * 1.1;
    e.fireT -= dt * tempo(w, e);
    if (e.burst > 0) {
      // Three necks: three streams that wind from side to side, with a lane between each two of them.
      e.charge = 1;
      if (e.fireT > 0) return;
      const k = 9 - e.burst;
      const lanes = e.elite ? 5 : 3;
      spray(w, e, 'orb', e.a + Math.sin(k * 0.8) * 0.13 * e.b, lanes, 0.36, 16);
      muzzle(w, e, 'orb', 1.2);
      e.burst--;
      e.fireT = e.burst > 0 ? 0.17 : 1.15;
      return;
    }
    facePlayer(w, e, 1.6, dt);
    e.charge = clamp01(1 - e.fireT / 0.6);
    if (e.fireT > 0 || !canFire(w, e)) return;
    e.burst = 9;
    e.a = w.aim(e.x, e.z, 0.1);
    e.b = w.rng.sign();
  },

  pod(w, e, dt) {
    facePlayer(w, e, 1.2, dt);
    if (e.state === 0) {
      if (flyIn(e, 1.4)) e.state = 1;
      return;
    }
    if (e.state === 1) {
      // Sinks without a single shot. The glow tells how much time is left.
      e.timer += dt;
      e.z += POD.sink * w.heat.speed * dt;
      e.x = e.hx + Math.sin(e.timer * 1.1) * 1.5;
      e.charge = clamp01((e.z - e.hz) / (POD.opens - e.hz)) * 0.8;
      if (e.z < POD.opens) return;
      e.state = 2;
      e.timer = 0;
      return;
    }
    if (!w.player.alive) return;
    e.timer += dt * Math.sqrt(tempo(w, e));
    e.charge = 0.8 + 0.2 * clamp01(e.timer / POD.swell);
    if (e.timer < POD.swell) return;
    const count = e.elite ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const side = i - (count - 1) / 2;
      w.spawnEnemy('mite', e.x + side * 0.9, e.z, { heading: e.heading - side * 0.75, y: -0.4 });
    }
    burstAround(w, e, 'orb', e.elite ? 14 : 10, 10.5);
    muzzle(w, e, 'orb', 1.6);
    w.emit({ t: 'launch', x: e.x, z: e.z });
    e.dead = true;
  },
};

/** The beam between two Lashes. It ends when one of them is gone. */
const join = (w: World, a: Enemy, b: Enemy): void => {
  const ids = [a.id, b.id];
  w.spawnBeam({
    x: a.x,
    z: a.z,
    heading: 0,
    width: 0.9,
    warm: warning(1, tempo(w, a)),
    live: 30,
    follow: (beam) => {
      if (a.dead || b.dead || a.id !== ids[0] || b.id !== ids[1]) return false;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const before = beam.heading;
      beam.x = a.x;
      beam.z = a.z;
      beam.len = Math.hypot(dx, dz);
      beam.heading = before + angleDelta(before, Math.atan2(-dx, -dz));
      return true;
    },
  });
};

export const updateEnemies = (w: World, dt: number): void => {
  const { enemies } = w;
  for (let i = enemies.count - 1; i >= 0; i--) {
    const e = enemies.items[i]!;
    e.px = e.x;
    e.py = e.y;
    e.pz = e.z;
    e.pheading = e.heading;
    e.pbank = e.bank;
    e.age += dt;
    e.flash = Math.max(0, e.flash - dt * 9);
    if (e.dead) continue;
    // Its own way first, and on top of that whatever pulls it.
    e.x -= e.tugX;
    e.z -= e.tugZ;
    BEHAVIOUR[e.kind](w, e, dt);
    if (w.hole.left > 0 || e.tugX !== 0 || e.tugZ !== 0) tug(w, e, STEP);
    e.x += e.tugX;
    e.z += e.tugZ;
  }
  // Behaviours can spawn new enemies, so removal happens in a second pass.
  for (let i = enemies.count - 1; i >= 0; i--) {
    const e = enemies.items[i]!;
    const outside =
      e.z > ARENA.cullZ + e.r || (e.age > 2 && (Math.abs(e.x) > ARENA.cullX + 4 || e.z < ARENA.cullTop - 10));
    if (e.dead || outside) {
      e.dead = true;
      enemies.free(i);
    }
  }
};
