import { angleDelta, damp, turnTowards } from '@/core/math';
import { MISSILE } from '@/content/weapons';
import { ARENA, HIT_HEIGHT } from './config';
import type { Shot } from './types';
import type { World } from './world';

/** Finds the best thing for a missile to chase: close, and roughly in front of it. */
const findTarget = (w: World, s: Shot): { id: number; x: number; z: number } | null => {
  let best = Infinity;
  let found: { id: number; x: number; z: number } | null = null;
  const consider = (id: number, x: number, z: number, bias: number): void => {
    if (z > s.z + 4 || z < -58 || Math.abs(x) > 27) return;
    const dx = x - s.x;
    const dz = z - s.z;
    const cost = dx * dx + dz * dz * 0.6 + bias;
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

const steerMissile = (w: World, s: Shot, dt: number): void => {
  let target = s.target ? locate(w, s.target) : null;
  if (!target && s.age > 0.12) {
    const found = findTarget(w, s);
    s.target = found?.id ?? 0;
    target = found;
  }
  const speed = damp(Math.hypot(s.vx, s.vz), MISSILE.speed, 4, dt);
  if (target) {
    const want = Math.atan2(-(target.x - s.x), -(target.z - s.z));
    s.heading = turnTowards(s.heading, s.heading + angleDelta(s.heading, want), MISSILE.turn * dt);
  }
  s.vx = -Math.sin(s.heading) * speed;
  s.vz = -Math.cos(s.heading) * speed;
};

export const updateShots = (w: World, dt: number, hostileDt: number): void => {
  const { friendly, hostile } = w;
  for (let i = friendly.count - 1; i >= 0; i--) {
    const s = friendly.items[i]!;
    s.px = s.x;
    s.pz = s.z;
    s.pheading = s.heading;
    s.age += dt;
    s.life -= dt;
    if (s.kind === 'missile') steerMissile(w, s, dt);
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    if (s.life <= 0 || s.z < -66 || Math.abs(s.x) > ARENA.cullX) friendly.free(i);
  }
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    s.px = s.x;
    s.pz = s.z;
    s.pheading = s.heading;
    s.age += hostileDt;
    s.life -= hostileDt;
    s.x += s.vx * hostileDt;
    s.z += s.vz * hostileDt;
    if (s.kind === 'shard') s.heading += hostileDt * 7;
    if (s.life <= 0 || s.z > ARENA.cullZ || s.z < -78 || Math.abs(s.x) > ARENA.cullX) hostile.free(i);
  }
};
