import { distSqToSegment } from '@/core/math';
import { scorch, targetsOf } from './targets';
import type { Fire } from './types';
import type { World } from './world';

/** Sets a line on fire. The second point can still move while the fire is young. */
export const lightFire = (
  w: World,
  o: {
    x: number;
    z: number;
    x2: number;
    z2: number;
    r: number;
    life: number;
    dps: number;
    speed: number;
    eats?: boolean;
  },
): Fire | null => {
  const f = w.fires.spawn();
  if (!f) return null;
  Object.assign(f, o);
  f.id = w.newId();
  f.px = o.x;
  f.pz = o.z;
  f.y = f.py = 0;
  f.vx = f.vz = 0;
  f.age = 0;
  f.eats = o.eats ?? false;
  return f;
};

/** 0..1, how far it has spread to its second point. */
export const fireSpread = (f: Fire): number => {
  const len = Math.hypot(f.x2 - f.x, f.z2 - f.z);
  return len < 0.01 ? 1 : Math.min(1, (f.age * f.speed) / len);
};

export const updateFires = (w: World, dt: number): void => {
  const { fires, hostile } = w;
  if (fires.count === 0) return;
  const targets = targetsOf(w);
  for (let i = fires.count - 1; i >= 0; i--) {
    const f = fires.items[i]!;
    f.age += dt;
    if (f.age >= f.life) {
      fires.free(i);
      continue;
    }
    const k = fireSpread(f);
    const x = f.x + (f.x2 - f.x) * k;
    const z = f.z + (f.z2 - f.z) * k;
    for (const t of targets) {
      const reach = f.r + t.it.r;
      if (distSqToSegment(t.it.x, t.it.z, f.x, f.z, x, z) < reach * reach) scorch(w, t, f.dps * dt);
    }
    if (!f.eats) continue;
    for (let j = hostile.count - 1; j >= 0; j--) {
      const s = hostile.items[j]!;
      const reach = f.r + s.r;
      if (distSqToSegment(s.x, s.z, f.x, f.z, x, z) < reach * reach) hostile.free(j);
    }
  }
};

/** Everything that still burns from an earlier hit. */
export const updateBurns = (w: World, dt: number): void => {
  for (const t of targetsOf(w, false)) {
    if (t.kind === 'rock' || t.it.burn <= 0) continue;
    t.it.burn -= dt;
    scorch(w, t, t.it.burnDps * dt);
    if (t.it.burn <= 0) t.it.burnDps = 0;
  }
};
