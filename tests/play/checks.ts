import { maxLevel } from '@/sim/cards';
import { ARENA, LIMITS } from '@/sim/config';
import type { World } from '@/sim/world';

const finite = (...n: number[]): boolean => n.every(Number.isFinite);

/** Looks for things that must never happen. Returns the first one it finds. */
export const problem = (w: World): string | null => {
  const p = w.player;
  if (!finite(p.x, p.z, p.vx, p.vz, p.hull, p.shield, p.overdrive, p.dashCd, w.score.points))
    return 'the ship has a broken number';
  if (p.hull > p.stats.hull + 1e-6 || p.shield > p.stats.shield + 1e-6)
    return 'more hull or shield than the ship can have';
  if (p.level < 1 || p.level > maxLevel(p) || p.nova < 0 || p.nova > p.stats.novaMax || p.lives < 0)
    return `level ${p.level}, nova ${p.nova}, lives ${p.lives}`;
  if (w.score.multiplier < 1 || w.score.multiplier > 8) return `multiplier ${w.score.multiplier}`;
  // A new ship flies in from below.
  if (
    w.phase === 'fight' &&
    p.alive &&
    p.respawnT <= 0 &&
    (Math.abs(p.x) > ARENA.halfW + 0.1 || p.z > ARENA.maxZ + 0.1 || p.z < ARENA.minZ - 0.1)
  )
    return `the ship left the arena: ${p.x}, ${p.z}`;
  for (const [name, pool] of Object.entries({
    friendly: w.friendly,
    hostile: w.hostile,
    enemies: w.enemies,
    rocks: w.rocks,
    pickups: w.pickups,
    beams: w.beams,
    fires: w.fires,
  })) {
    for (let i = 0; i < pool.count; i++) {
      const m = pool.items[i]!;
      if (!finite(m.x, m.y, m.z, m.r)) return `${name} ${i} has a broken place`;
      if (Math.abs(m.x) > 140 || Math.abs(m.z) > 260)
        return `${name} ${i} is lost in space at ${m.x.toFixed(0)}, ${m.z.toFixed(0)}`;
    }
  }
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.items[i]!;
    // Whatever was destroyed in this step leaves in the next one.
    if (!(e.hp > 0) && !e.dead) return `a ${e.kind} without health is still there`;
  }
  // A second heart that works once per flight waits forever.
  if (![p.starT, p.stormT, p.moonA, w.hostileScale, w.hole.left, w.ray.left].every(Number.isFinite) || !(p.heartT >= 0))
    return 'a power has a broken number';
  const b = w.boss;
  if (b) {
    if (!finite(b.x, b.y, b.z, b.hp, b.heading)) return 'the boss has a broken number';
    for (const part of b.parts)
      if (!finite(part.hp) || part.hp > part.maxHp) return `boss part ${part.key} has ${part.hp} of ${part.maxHp}`;
  }
  return null;
};

export interface Peak {
  hostile: number;
  friendly: number;
  enemies: number;
  rocks: number;
  pickups: number;
}

/** Nothing may ever be missing because a pool was full. */
export const roomLeft = (peak: Peak): boolean =>
  peak.hostile < LIMITS.hostileShots &&
  peak.friendly < LIMITS.friendlyShots &&
  peak.enemies < LIMITS.enemies &&
  peak.rocks < LIMITS.rocks &&
  peak.pickups < LIMITS.pickups;
