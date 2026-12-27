import { angleDelta, clamp, damp, turnTowards } from '@/core/math';
import { BEE, DISC, MISSILE } from '@/content/weapons';
import { ARENA, GLASS_X, HIT_HEIGHT } from './config';
import type { Shot } from './types';
import type { World } from './world';

/** Finds the best thing for a missile to chase: close, and roughly in front of it. */
const findTarget = (w: World, s: Shot): { id: number; x: number; z: number } | null => {
  let best = Infinity;
  let found: { id: number; x: number; z: number } | null = null;
  const consider = (id: number, x: number, z: number, bias: number): void => {
    if (z > s.z + 4 || z < -58 || Math.abs(x) > 27 || s.hits.includes(id)) return;
    const dx = x - s.x;
    const dz = z - s.z;
    // Every missile of a swarm has a taste of its own, so they do not all chase the same thing.
    const taste = s.kind === 'swarm' ? 1 + 1.4 * ((s.id * 0.618 + id * 0.382) % 1) : 1;
    const cost = (dx * dx + dz * dz * 0.6 + bias) * taste;
    if (cost < best) {
      best = cost;
      found = { id, x, z };
    }
  };
  const { enemies, boss, rocks } = w;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i]!;
    if (!e.dead && Math.abs(e.y) < HIT_HEIGHT) consider(e.id, e.x, e.z, e.kind === 'mine' ? 500 : 0);
  }
  if (boss && boss.state === 'fight') {
    for (const part of boss.parts) if (part.state === 'open') consider(part.id, part.x, part.z, 100);
  }
  if (!found) {
    for (let i = 0; i < rocks.count; i++) {
      const r = rocks.items[i]!;
      consider(r.id, r.x, r.z, 200);
    }
  }
  return found;
};

const locate = (w: World, id: number): { x: number; z: number } | null => {
  const { enemies, boss, rocks } = w;
  for (let i = 0; i < enemies.count; i++) if (enemies.items[i]!.id === id) return enemies.items[i]!;
  if (boss) for (const part of boss.parts) if (part.id === id && part.state === 'open') return part;
  for (let i = 0; i < rocks.count; i++) if (rocks.items[i]!.id === id) return rocks.items[i]!;
  return null;
};

/** Seekers turn after the ship for this long, but not faster than this. After that they fly on straight. */
export const SEEKER = { time: 2.3, turn: 1.25 } as const;

const steerSeeker = (w: World, s: Shot, dt: number): void => {
  if (s.age > SEEKER.time || !w.player.alive) return;
  const speed = Math.hypot(s.vx, s.vz);
  const turn = SEEKER.turn * dt;
  s.heading += clamp(angleDelta(s.heading, w.aim(s.x, s.z)), -turn, turn);
  s.vx = -Math.sin(s.heading) * speed;
  s.vz = -Math.cos(s.heading) * speed;
};

const steerMissile = (w: World, s: Shot, dt: number): void => {
  let target = s.target ? locate(w, s.target) : null;
  if (!target && s.age > 0.12) {
    let found = findTarget(w, s);
    if (!found && s.hits.length > 0) {
      // Nobody else around. Then it is allowed to go back.
      s.hits.length = 0;
      found = findTarget(w, s);
    }
    s.target = found?.id ?? 0;
    target = found;
  }
  const { speed: top, turn } = s.kind === 'swarm' ? BEE : MISSILE;
  const speed = damp(Math.hypot(s.vx, s.vz), top, 4, dt);
  if (target) {
    const want = Math.atan2(-(target.x - s.x), -(target.z - s.z));
    s.heading = turnTowards(s.heading, s.heading + angleDelta(s.heading, want), turn * dt);
  }
  s.vx = -Math.sin(s.heading) * speed;
  s.vz = -Math.cos(s.heading) * speed;
};

/** Sends a blade back to the ship. From now on it can hit everything once more. */
export const turnBlade = (s: Shot): void => {
  s.turned = true;
  s.age = DISC.out;
  s.hits.length = 0;
};

const flyBlade = (w: World, s: Shot, dt: number): void => {
  if (!s.turned) {
    const speed = DISC.speed * (1 - s.age / DISC.out);
    if (speed > 0) {
      s.vx = -Math.sin(s.heading) * speed;
      s.vz = -Math.cos(s.heading) * speed;
      return;
    }
    turnBlade(s);
  }
  const speed = Math.min(DISC.back, DISC.speed * (s.age / DISC.out - 1));
  const dx = w.player.x - s.x;
  const dz = w.player.z - s.z;
  const d = Math.hypot(dx, dz);
  if (d < 1.4 + speed * dt) {
    s.life = 0;
    return;
  }
  s.vx = (dx / d) * speed;
  s.vz = (dz / d) * speed;
  s.heading = Math.atan2(-dx, -dz);
};

/** Blades and missiles find their own way. Everything else comes back from the glass, but only once. */
const reflect = (w: World, s: Shot): void => {
  if (s.turned || Math.abs(s.x) < GLASS_X || s.x * s.vx <= 0) return;
  s.x = 2 * GLASS_X * Math.sign(s.x) - s.x;
  s.vx = -s.vx;
  s.heading = -s.heading;
  s.turned = true;
  s.hits.length = 0;
  w.emit({ t: 'glassHit', x: s.x, z: s.z });
};

export const updateShots = (w: World, dt: number, hostileDt: number): void => {
  const { friendly, hostile } = w;
  const glass = w.glass.left > 0;
  for (let i = friendly.count - 1; i >= 0; i--) {
    const s = friendly.items[i]!;
    s.px = s.x;
    s.pz = s.z;
    s.pheading = s.heading;
    s.age += dt;
    s.life -= dt;
    if (s.kind === 'missile' || s.kind === 'swarm') steerMissile(w, s, dt);
    else if (s.kind === 'disc') flyBlade(w, s, dt);
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    if (glass && s.kind !== 'missile' && s.kind !== 'swarm' && s.kind !== 'disc') reflect(w, s);
    if (s.life <= 0 || s.z < -66 || Math.abs(s.x) > ARENA.cullX) friendly.free(i);
  }
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    s.px = s.x;
    s.pz = s.z;
    s.pheading = s.heading;
    s.age += hostileDt;
    s.life -= hostileDt;
    if (s.kind === 'seeker') steerSeeker(w, s, hostileDt);
    s.x += s.vx * hostileDt;
    s.z += s.vz * hostileDt;
    if (glass) reflect(w, s);
    if (s.kind === 'shard') s.heading += hostileDt * 7;
    if (s.life <= 0 || s.z > ARENA.cullZ || s.z < -78 || Math.abs(s.x) > ARENA.cullX) hostile.free(i);
  }
};
