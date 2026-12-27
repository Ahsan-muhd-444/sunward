import { clamp, damp, easeInCubic, easeOutCubic, lerp } from '@/core/math';
import { DRONE, LANCE, MAX_LEVEL, MISSILE, OVERDRIVE, PULSE, SCATTER, type GunLevel } from '@/content/weapons';
import { ARENA, INTRO_TIME, OUTRO_TIME, RESPAWN_TIME } from './config';
import type { FriendlyShot, Player, PlayerInput, PlayerStats, Shot } from './types';
import type { World } from './world';

const DASH_TIME = 0.2;
const DASH_SAFE_TIME = 0.34;
const DASH_ROLL_TIME = 0.44;
/** After a hit the ship cannot be hurt for a moment, so one mistake is one hit. */
const MERCY_TIME = 0.5;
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
  dashT: 0,
  dashCd: 0,
  dashX: 0,
  dashZ: 0,
  dashSpin: 0,
  weapon: stats.weapon,
  level: clamp(stats.startLevel, 1, MAX_LEVEL),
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
  move(p, input, dt);
  regenerate(w, dt);
  useSpecials(w, input);
  updateOverdrive(w, dt);
  updateDrones(p, dt);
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

const move = (p: Player, input: PlayerInput, dt: number): void => {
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
  } else {
    steer(p, vx, vz, accel, dt);
  }
  p.dashSpin = Math.max(0, p.dashSpin - dt / DASH_ROLL_TIME);

  if (p.x < -ARENA.halfW || p.x > ARENA.halfW) {
    p.x = clamp(p.x, -ARENA.halfW, ARENA.halfW);
    p.vx = 0;
  }
  if (p.z < ARENA.minZ || p.z > ARENA.maxZ) {
    p.z = clamp(p.z, ARENA.minZ, ARENA.maxZ);
    p.vz = 0;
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
export const damagePlayer = (w: World, amount: number, dirX: number, dirZ: number): boolean => {
  const p = w.player;
  if (!p.alive || p.invuln > 0 || w.phase !== 'fight') return false;
  let left = amount * w.difficulty.damage;
  p.sinceHit = 0;
  p.invuln = MERCY_TIME;

  if (p.shield > 0) {
    const taken = Math.min(p.shield, left);
    p.shield -= taken;
    left -= taken;
    w.stats.shieldDamage += taken;
    w.emit({ t: 'shieldHit', x: p.x, z: p.z, dirX, dirZ, amount: taken });
    if (p.shield <= 0) {
      p.shield = 0;
      w.emit({ t: 'shieldDown' });
      // A breaking shield soaks up part of the hit.
      left *= 0.4;
    }
  }
  if (left > 0) {
    p.hull = Math.max(0, p.hull - left);
    w.stats.hullDamage += left;
    w.score.onHullHit(w);
    w.emit({ t: 'hullHit', x: p.x, z: p.z, amount: left, left: p.hull / p.stats.hull });
    if (p.hull <= 0) die(w);
  }
  return true;
};

const die = (w: World): void => {
  const p = w.player;
  p.alive = false;
  p.lives--;
  p.respawnT = 0;
  if (p.overdriveT > 0) endOverdrive(w);
  p.drones = 0;
  p.level = Math.max(1, p.level - 1);
  p.missiles = Math.max(0, p.missiles - 1);
  w.stats.deaths++;
  w.emit({ t: 'playerDeath', x: p.x, z: p.z, livesLeft: p.lives });
  p.respawnT = p.lives > 0 ? RESPAWN_TIME : GAME_OVER_DELAY;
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
  if (input.nova && p.nova > 0 && !w.novaWave.active) {
    p.nova--;
    p.invuln = Math.max(p.invuln, 1.3);
    w.stats.novas++;
    const n = w.novaWave;
    n.active = true;
    n.x = p.x;
    n.z = p.z;
    n.r = n.pr = 0;
    n.hit.clear();
    w.emit({ t: 'nova', x: p.x, z: p.z });
  }
  if (input.overdrive && p.overdrive >= 1 && p.overdriveT <= 0) {
    p.overdriveT = p.stats.overdriveTime;
    w.stats.overdrives++;
    w.emit({ t: 'overdrive', on: true });
  }
};

const updateOverdrive = (w: World, dt: number): void => {
  const p = w.player;
  if (p.overdriveT <= 0) return;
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

// ---------------------------------------------------------------- weapons

const updateDrones = (p: Player, dt: number): void => {
  if (p.drones <= 0) return;
  p.droneT -= dt;
  if (p.droneT > 0) return;
  p.drones--;
  p.droneT = DRONE.time;
};

const shoot = (
  w: World,
  kind: FriendlyShot,
  x: number,
  z: number,
  heading: number,
  speed: number,
  dmg: number,
  life: number,
  r: number,
  pierce = 0,
): Shot | null => {
  const s = w.friendly.spawn();
  if (!s) return null;
  s.id = w.newId();
  s.kind = kind;
  s.x = s.px = x;
  s.z = s.pz = z;
  s.y = s.py = 0;
  s.vx = -Math.sin(heading) * speed;
  s.vz = -Math.cos(heading) * speed;
  s.heading = s.pheading = heading;
  s.dmg = dmg;
  s.r = r;
  s.age = 0;
  s.life = life;
  s.pierce = pierce;
  s.lastHit = 0;
  s.target = 0;
  s.grazed = false;
  return s;
};

const launchMissile = (w: World, offsetX: number, heading: number, dmg: number): void => {
  const p = w.player;
  shoot(w, 'missile', p.x + offsetX, p.z + 0.2, heading, 20, dmg, MISSILE.life, MISSILE.r);
  w.emit({ t: 'launch', x: p.x + offsetX, z: p.z });
};

const fire = (w: World, input: PlayerInput, dt: number): void => {
  const p = w.player;
  const { stats } = p;
  // Timers may go below zero by one step. The rest counts towards the next shot, so no time is lost.
  const passed = dt * stats.fireRate * (p.overdriveT > 0 ? OVERDRIVE.fireRate : 1);
  p.fireT = Math.max(p.fireT - passed, -passed);
  p.missileT = Math.max(p.missileT - passed, -passed);
  p.rocketT = Math.max(p.rocketT - passed, -passed);
  p.droneFireT = Math.max(p.droneFireT - passed, -passed);
  p.firing = input.fire;
  if (!input.fire) return;

  const lv = p.level - 1;
  if (p.weapon === 'lance') {
    const lance = LANCE[lv]!;
    p.lance.active = true;
    p.lance.width = lance.width;
    if (p.fireT <= 0) {
      // Counted like shots so that accuracy also works for the beam.
      p.fireT += 0.1;
      w.emit({ t: 'fire', weapon: 'lance', level: p.level, x: p.x, z: p.z });
      w.stats.shots++;
      if (p.lance.hitting) w.stats.hits++;
    }
  } else {
    const gun: GunLevel = (p.weapon === 'pulse' ? PULSE : SCATTER)[lv]!;
    if (p.fireT <= 0) {
      p.fireT += gun.interval;
      for (const m of gun.muzzles) {
        shoot(w, m.kind, p.x + m.x, p.z + m.z, m.angle, m.speed, m.dmg * stats.damage, m.life, m.r, m.pierce);
      }
      w.stats.shots += gun.muzzles.length;
      w.emit({ t: 'fire', weapon: p.weapon, level: p.level, x: p.x, z: p.z });
    }
    if (gun.rocket > 0 && p.rocketT <= 0) {
      p.rocketT += gun.rocket;
      launchMissile(w, 0, 0, MISSILE.dmg * 0.8 * stats.missileDamage);
    }
  }

  if (p.missiles > 0 && p.missileT <= 0) {
    p.missileT += MISSILE.interval[p.missiles - 1]!;
    const side = w.stats.shots % 2 === 0 ? 1 : -1;
    launchMissile(w, side * 1.5, -side * 0.75, MISSILE.dmg * stats.missileDamage);
  }

  if (p.drones > 0 && p.droneFireT <= 0) {
    p.droneFireT += DRONE.interval;
    for (let i = 0; i < p.drones; i++) {
      const side = i === 0 ? -1 : 1;
      const x = p.x + side * DRONE.offsetX;
      const z = p.z + DRONE.offsetZ - 0.8;
      shoot(w, 'drone', x, z, 0, 84, DRONE.dmg * stats.damage, 1, 0.3);
      w.emit({ t: 'droneFire', x, z });
    }
  }
};
