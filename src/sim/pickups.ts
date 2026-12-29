import { damp } from '@/core/math';
import { DRONE, MAX_LEVEL, MISSILE } from '@/content/weapons';
import { maxLevel } from './cards';
import { ARENA } from './config';
import { chargeOverdrive } from './player';
import { STAR } from './powers';
import type { Pickup } from './types';
import type { World } from './world';

/** Seconds a weapon crate shows each weapon before it changes. */
export const CRATE_CYCLE = 1.5;

export const updatePickups = (w: World, dt: number): void => {
  const { pickups, player } = w;
  const magnet = player.stats.magnet;
  for (let i = pickups.count - 1; i >= 0; i--) {
    const p = pickups.items[i]!;
    p.px = p.x;
    p.pz = p.z;
    p.py = p.y;
    p.age += dt;
    p.life -= dt;

    const dx = player.x - p.x;
    const dz = player.z - p.z;
    const dist = Math.hypot(dx, dz);
    const isSalvage = p.kind === 'salvage';
    // When the fight is over, everything left on the field flies to the ship.
    const collectAll = w.phase === 'outro' || w.phase === 'boss';
    const range = isSalvage ? magnet * 1.5 : magnet;
    if (player.alive && p.age > 0.35 && (dist < range || p.pulled || collectAll)) {
      p.pulled = true;
      const pull = 24 + p.age * 16 + (collectAll ? 30 : 0);
      const k = 1 / Math.max(dist, 0.001);
      p.vx = damp(p.vx, dx * k * pull, 9, dt);
      p.vz = damp(p.vz, dz * k * pull, 9, dt);
    } else if (p.stays) {
      p.vx = p.vz = 0;
    } else if (isSalvage) {
      p.vx = damp(p.vx, 0, 2.2, dt);
      p.vz = damp(p.vz, 5.5, 2.2, dt);
    } else {
      p.vx = damp(p.vx, Math.sin(p.age * 1.7 + p.id) * 2.4, 2.5, dt);
      p.vz = damp(p.vz, 5, 1.6, dt);
      if (p.kind === 'weapon') {
        const step = Math.floor(p.age / CRATE_CYCLE) + p.id;
        p.variant = p.faces[step % p.faces.length]!;
      }
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    if (!p.pulled) {
      if (p.x < -ARENA.halfW && p.vx < 0) p.vx = 2;
      if (p.x > ARENA.halfW && p.vx > 0) p.vx = -2;
    }

    if (player.alive && dist < p.r + player.stats.bodyR + (isSalvage ? 0.3 : 0.5)) {
      collect(w, p);
      pickups.free(i);
    } else if (p.life <= 0 || p.z > ARENA.cullZ) {
      pickups.free(i);
    }
  }
};

const collect = (w: World, item: Pickup): void => {
  const p = w.player;
  const { stats } = p;
  switch (item.kind) {
    case 'salvage':
      w.stats.salvage += item.value;
      w.score.add(w, 5 * item.value);
      break;
    case 'power':
      if (p.level < maxLevel(p)) p.level++;
      else w.score.add(w, 1500);
      break;
    case 'weapon':
      // Same weapon: one level up. New weapon: keep the level, so trying things is never a loss.
      if (p.weapon === item.variant) {
        if (p.level < maxLevel(p)) p.level++;
        else w.score.add(w, 1500);
      } else {
        p.weapon = item.variant;
        // The super form belongs to one weapon.
        p.level = Math.min(p.level, MAX_LEVEL);
      }
      break;
    case 'shield':
      p.shield = stats.shield;
      p.sinceHit = 99;
      break;
    case 'repair':
      p.hull = Math.min(stats.hull, p.hull + stats.hull * 0.4);
      break;
    case 'missile':
      p.missiles = Math.min(MISSILE.max, p.missiles + 1);
      break;
    case 'drone':
      p.drones = Math.min(DRONE.max, p.drones + 1);
      p.droneT = DRONE.time;
      break;
    case 'nova':
      p.nova = Math.min(stats.novaMax, p.nova + 1);
      break;
    case 'life':
      p.lives++;
      break;
    case 'star':
      p.starT = STAR.time;
      break;
  }
  if (item.kind !== 'salvage') {
    w.stats.pickups++;
    w.score.add(w, 250);
    chargeOverdrive(w, 0.05);
  }
  w.emit({ t: 'pickup', kind: item.kind, x: item.x, z: item.z, value: item.value, weapon: p.weapon });
};
