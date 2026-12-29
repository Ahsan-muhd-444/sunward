import { clamp, damp, easeInCubic, easeOutCubic, lerp } from '@/core/math';
import { MAX_LEVEL } from '@/content/weapons';
import { rankOf } from './cards';
import { ARENA, INTRO_TIME, OUTRO_TIME, RESPAWN_TIME } from './config';
import { fire, updateDrones } from './guns';
import { dashFire, releaseNova, secondHeart, sunActive, useSun } from './powers';
import type { PickupId, Player, PlayerInput, PlayerStats, ThreatId } from './types';
import type { World } from './world';

const DASH_TIME = 0.2;
const DASH_SAFE_TIME = 0.34;
const DASH_ROLL_TIME = 0.44;
/** A hit takes the shots around the ship with it, as far as this. */
const MERCY_REACH = 7.5;
/** What a Nova leaves of a ship that it saves: parts of its hull and shield, and some seconds to get away. */
const LIFELINE = { hull: 0.4, shield: 0.5, safe: 2.6 } as const;
const GAME_OVER_DELAY = 2.4;

export const createPlayer = (stats: PlayerStats): Player => ({
  id: 0,
  x: 0,
  y: 0,
  z: 30,
  px: 0,
  py: 0,
  pz: 30,
  vx: 0,
  vz: 0,
  r: stats.hitR,
  age: 0,
  stats,
  alive: true,
  bank: 0,
  pbank: 0,
  pitch: 0,
  ppitch: 0,
  shield: stats.shield,
  hull: stats.hull,
  lives: stats.lives,
  sinceHit: 99,
  invuln: 0,
  dashSafe: 0,
  dashT: 0,
  dashCd: 0,
  dashX: 0,
  dashZ: 0,
  dashSpin: 0,
  weapon: stats.weapon,
  level: clamp(stats.startLevel, 1, MAX_LEVEL),
  powers: {},
  gifts: { life: 0, cell: 0, hull: 0 },
  sun: 'nova',
  fused: null,
  missiles: stats.startMissiles,
  drones: 0,
  droneT: 0,
  droneFireT: 0,
  nova: stats.novaStart,
  overdrive: 0,
  overdriveT: 0,
  fireT: 0,
  missileT: 0,
  rocketT: 0,
  firing: false,
  lance: { active: false, len: 0, width: 0, hitZ: 0, hitting: false },
  respawnT: 0,
  thrust: 1,
  starT: 0,
  heartT: 0,
  wingT: 0,
  wingmanT: 0,
  stormT: 1,
  moonA: 0,
  pmoonA: 0,
  moons: Array.from({ length: 3 }, () => ({ hitT: 0, restT: 0 })),
  trail: null,
});

export const updatePlayer = (w: World, input: PlayerInput, dt: number): void => {
  const p = w.player;
  p.px = p.x;
  p.py = p.y;
  p.pz = p.z;
  p.pbank = p.bank;
  p.ppitch = p.pitch;
  p.age += dt;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dashSafe = Math.max(0, p.dashSafe - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.lance.active = false;
  p.firing = false;

  if (!p.alive) {
    waitForRespawn(w, dt);
    return;
  }

  switch (w.phase) {
    case 'intro': {
      const t = clamp(w.phaseT / (INTRO_TIME - 0.5), 0, 1);
      p.x = 0;
      p.z = lerp(34, 1, easeOutCubic(t));
      p.thrust = lerp(1.6, 0.8, t);
      p.bank = Math.sin(w.phaseT * 2.4) * 0.18 * (1 - t);
      p.pitch = 0;
      p.vx = 0;
      p.vz = 0;
      return;
    }
    case 'boss':
      // The player watches the entrance from a safe place.
      steer(p, clamp(-p.x * 1.6, -9, 9), clamp((3 - p.z) * 1.6, -9, 9), 4, dt);
      p.thrust = 0.7;
      regenerate(w, dt);
      return;
    case 'outro':
      flyOut(w, dt);
      return;
    default:
      break;
  }

  if (p.respawnT > 0) {
    // Flying back in after losing a ship.
    p.respawnT = Math.max(0, p.respawnT - dt);
    p.z = lerp(3, 26, easeInCubic(p.respawnT / 0.8));
    p.thrust = 1.5;
    if (p.respawnT > 0) return;
  }

  startDash(w, input);
  move(w, input, dt);
  regenerate(w, dt);
  useSpecials(w, input);
  updateOverdrive(w, dt);
  if (!w.offer) updateDrones(p, dt);
  fire(w, input, dt);
};

// ---------------------------------------------------------------- movement

const steer = (p: Player, vx: number, vz: number, rate: number, dt: number): void => {
  p.vx = damp(p.vx, vx, rate, dt);
  p.vz = damp(p.vz, vz, rate, dt);
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  const top = p.stats.speed;
  p.bank = damp(p.bank, clamp(-p.vx / top, -1.2, 1.2) * 0.72, 11, dt);
  p.pitch = damp(p.pitch, clamp(p.vz / top, -1, 1) * 0.24, 9, dt);
};

const move = (w: World, input: PlayerInput, dt: number): void => {
  const p = w.player;
  const { speed, accel } = p.stats;
  let vx = 0;
  let vz = 0;
  if (input.target) {
    // Mouse and touch: fly to the pointer, slowing down as we get close.
    vx = (input.target.x - p.x) * 13;
    vz = (input.target.z - p.z) * 13;
    const len = Math.hypot(vx, vz);
    const max = speed * 1.25;
    if (len > max) {
      vx *= max / len;
      vz *= max / len;
    }
  } else {
    const len = Math.max(1, Math.hypot(input.moveX, input.moveZ));
    vx = (input.moveX / len) * speed;
    vz = (input.moveZ / len) * speed;
  }

  if (p.dashT > 0) {
    p.dashT = Math.max(0, p.dashT - dt);
    vx = p.dashX * speed * 2.7;
    vz = p.dashZ * speed * 2.7;
    steer(p, vx, vz, 60, dt);
    if (p.dashT <= 0) p.trail = null;
  } else {
    steer(p, vx, vz, accel, dt);
  }
  p.dashSpin = Math.max(0, p.dashSpin - dt / DASH_ROLL_TIME);
  p.x += w.stream.x * dt;
  p.z += w.stream.z * dt;

  if (p.x < -ARENA.halfW || p.x > ARENA.halfW) {
    p.x = clamp(p.x, -ARENA.halfW, ARENA.halfW);
    p.vx = 0;
  }
  if (p.z < ARENA.minZ || p.z > ARENA.maxZ) {
    p.z = clamp(p.z, ARENA.minZ, ARENA.maxZ);
    p.vz = 0;
  }
  if (p.trail) {
    p.trail.x2 = p.x;
    p.trail.z2 = p.z;
  }
  const forward = clamp(-p.vz / speed, -1, 1);
  p.thrust = damp(p.thrust, 1 + forward * 0.55 + (p.dashSpin > 0 ? 0.7 : 0), 8, dt);
};

const startDash = (w: World, input: PlayerInput): void => {
  const p = w.player;
  if (!input.dash || p.dashCd > 0) return;
  let dx = input.target ? p.vx : input.moveX;
  let dz = input.target ? p.vz : input.moveZ;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) {
    // No direction held: roll towards the side with more room.
    dx = p.x > 0 ? -1 : 1;
    dz = 0;
  } else {
    dx /= len;
    dz /= len;
  }
  p.dashX = dx;
  p.dashZ = dz;
  p.dashT = DASH_TIME;
  p.dashSpin = 1;
  p.dashCd = p.stats.dashCooldown;
  p.invuln = Math.max(p.invuln, DASH_SAFE_TIME);
  p.dashSafe = DASH_SAFE_TIME;
  p.trail = dashFire(w);
  w.emit({ t: 'dash', x: p.x, z: p.z, dirX: dx, dirZ: dz });
};

const flyOut = (w: World, dt: number): void => {
  const p = w.player;
  const t = w.phaseT;
  p.invuln = 1;
  if (p.overdriveT > 0) endOverdrive(w);
  if (t < OUTRO_TIME * 0.5) {
    steer(p, clamp(-p.x * 1.4, -9, 9), clamp((2 - p.z) * 1.4, -9, 9), 4, dt);
    p.thrust = 0.8;
    return;
  }
  // A victory roll, then full power towards the sun.
  const k = clamp((t - OUTRO_TIME * 0.5) / (OUTRO_TIME * 0.5), 0, 1);
  p.vx = damp(p.vx, 0, 5, dt);
  p.vz = -lerp(0, 120, easeInCubic(k));
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  p.bank = damp(p.bank, 0, 5, dt);
  p.pitch = damp(p.pitch, 0.1, 4, dt);
  p.dashSpin = k > 0 && k < 0.55 ? 1 - k / 0.55 : 0;
  p.dashX = 1;
  p.thrust = lerp(1, 2.6, k);
};

// ---------------------------------------------------------------- shield, damage, lives

const regenerate = (w: World, dt: number): void => {
  const p = w.player;
  p.sinceHit += dt;
  const max = p.stats.shield;
  if (p.shield >= max || p.sinceHit < p.stats.shieldDelay) return;
  p.shield = Math.min(max, p.shield + p.stats.shieldRegen * dt);
  if (p.shield >= max) w.emit({ t: 'shieldFull' });
};

/** Hurts the player. Returns false when the hit did not count. */
export const damagePlayer = (w: World, amount: number, dirX: number, dirZ: number, by: ThreatId = 'rock'): boolean => {
  const p = w.player;
  if (!p.alive || p.invuln > 0 || p.starT > 0 || w.phase !== 'fight') return false;
  let left = amount * w.difficulty.damage * w.heat.damage;
  const whole = p.shield >= p.stats.shield;
  p.sinceHit = 0;
  w.hitBy[by] = (w.hitBy[by] ?? 0) + 1;
  w.lastHit = by;
  // One mistake is one hit.
  p.invuln = w.difficulty.mercy;
  w.pending.mercy = MERCY_REACH;

  if (p.shield > 0) {
    const taken = Math.min(p.shield, left);
    p.shield -= taken;
    left -= taken;
    w.stats.shieldDamage += taken;
    w.emit({ t: 'shieldHit', x: p.x, z: p.z, dirX, dirZ, amount: taken });
    if (left === 0) w.pending.mirror = true;
    if (p.shield <= 0) {
      p.shield = 0;
      w.emit({ t: 'shieldDown' });
      // A breaking shield soaks up part of the hit. And whatever it was, nobody dies from one hit out of nowhere.
      left *= 0.7;
      if (whole) left = Math.min(left, p.hull - 1);
    }
  }
  if (left > 0) {
    p.hull = Math.max(0, p.hull - left);
    w.stats.hullDamage += left;
    w.score.onHullHit(w);
    w.emit({ t: 'hullHit', x: p.x, z: p.z, amount: left, left: p.hull / p.stats.hull });
    if (p.hull <= 0 && !secondHeart(w) && !lifeline(w)) die(w);
  }
  return true;
};

/** The ship should be lost, but there is still a Nova on board, and it goes off by itself. */
const lifeline = (w: World): boolean => {
  const p = w.player;
  if (w.rescues >= w.difficulty.lifelines || p.nova <= 0) return false;
  w.rescues++;
  p.nova--;
  p.hull = p.stats.hull * LIFELINE.hull;
  p.shield = p.stats.shield * LIFELINE.shield;
  p.invuln = LIFELINE.safe;
  releaseNova(w);
  w.emit({ t: 'lifeline', x: p.x, z: p.z, left: p.nova });
  return true;
};

const die = (w: World): void => {
  const p = w.player;
  p.alive = false;
  p.lives--;
  p.respawnT = 0;
  if (p.overdriveT > 0) endOverdrive(w);
  p.drones = 0;
  p.starT = 0;
  p.trail = null;
  leavePower(w);
  w.stats.deaths++;
  w.emit({ t: 'playerDeath', x: p.x, z: p.z, livesLeft: p.lives });
  p.respawnT = p.lives > 0 ? RESPAWN_TIME : GAME_OVER_DELAY;
};

/**
 * A lost ship costs a weapon level and a missile rack. Both float on for a while, so the next pilot can win them
 * back. Without that one mistake would make the next one more likely, and a hard fight would become a hopeless one.
 */
const leavePower = (w: World): void => {
  const p = w.player;
  const lost: PickupId[] = [];
  if (p.level > 1) lost.push('power');
  if (p.missiles > 0) lost.push('missile');
  p.level = Math.max(1, p.level - 1);
  p.missiles = Math.max(0, p.missiles - 1);
  if (p.lives <= 0) return;
  lost.forEach((kind, i) => {
    const item = w.spawnPickup(kind, p.x, p.z);
    if (!item) return;
    // Up and away first, so that it comes back down when the new ship is there.
    item.vx = i === 0 ? -5 : 5;
    item.vz = -24;
  });
};

const waitForRespawn = (w: World, dt: number): void => {
  const p = w.player;
  p.respawnT -= dt;
  if (p.respawnT > 0) return;
  if (p.lives <= 0) {
    w.setPhase('over');
    w.emit({ t: 'gameOver' });
    return;
  }
  p.alive = true;
  p.hull = p.stats.hull;
  p.shield = p.stats.shield;
  p.x = p.px = 0;
  p.z = p.pz = 26;
  p.vx = p.vz = 0;
  p.bank = p.pbank = 0;
  p.dashT = 0;
  p.dashSpin = 0;
  p.invuln = 3;
  p.nova = Math.max(p.nova, p.stats.novaStart);
  p.respawnT = 0.8;
  w.emit({ t: 'respawn' });
};

// ---------------------------------------------------------------- nova and overdrive

const useSpecials = (w: World, input: PlayerInput): void => {
  const p = w.player;
  if (input.nova && p.nova > 0 && !sunActive(w)) {
    p.nova--;
    w.stats.novas++;
    useSun(w);
  }
  if (input.overdrive && p.overdrive >= 1 && p.overdriveT <= 0) {
    p.overdriveT = p.stats.overdriveTime;
    w.stats.overdrives++;
    w.emit({ t: 'overdrive', on: true });
    if (rankOf(p, 'overcharge') >= 3) useSun(w, true);
  }
};

const updateOverdrive = (w: World, dt: number): void => {
  const p = w.player;
  // Nothing to use it on in front of the gates.
  if (p.overdriveT <= 0 || w.offer) return;
  p.overdriveT = Math.max(0, p.overdriveT - dt);
  p.overdrive = p.overdriveT / p.stats.overdriveTime;
  if (p.overdriveT <= 0) endOverdrive(w);
};

const endOverdrive = (w: World): void => {
  const p = w.player;
  p.overdriveT = 0;
  p.overdrive = 0;
  w.emit({ t: 'overdrive', on: false });
};

/** Fills the Overdrive meter. */
export const chargeOverdrive = (w: World, amount: number): void => {
  const p = w.player;
  if (p.overdriveT > 0 || p.overdrive >= 1 || !p.alive) return;
  p.overdrive = Math.min(1, p.overdrive + amount * p.stats.overdriveGain);
  if (p.overdrive >= 1) w.emit({ t: 'overdriveReady' });
};
