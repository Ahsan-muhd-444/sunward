import { angleDelta, clamp, clamp01, damp, easeInOutCubic, easeOutCubic, lerp, turnTowards } from '@/core/math';
import { samplePath } from '@/content/paths';
import { ARENA } from './config';
import { killEnemy, lightMines, MINE_LIT } from './damage';
import type { Enemy, EnemyId, HostileShot } from './types';
import type { World } from './world';

const here = { x: 0, y: 0, z: 0 };
const ahead = { x: 0, y: 0, z: 0 };

/** Fire rate from difficulty, elite status and endless mode pressure. */
const tempo = (w: World, e: Enemy): number =>
  w.difficulty.fireRate * (e.elite ? 1.25 : 1) * (1 + Math.min(0.5, w.pressure * 0.03));

const shoot = (w: World, e: Enemy, kind: HostileShot, heading: number, speed: number, dmg = 16, r = 0.42): void => {
  const nose = e.r * 0.8;
  w.shootHostile(kind, e.x - Math.sin(heading) * nose, e.z - Math.cos(heading) * nose, heading, speed, dmg, r);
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

type Behaviour = (w: World, e: Enemy, dt: number) => void;

const BEHAVIOUR: Record<EnemyId, Behaviour> = {
  mite(w, e, dt) {
    if (e.path) {
      if (!followPath(e, dt)) e.dead = true;
      if (e.a > 0) {
        e.fireT -= dt * tempo(w, e);
        if (e.fireT <= 0 && canFire(w, e)) {
          e.fireT = 2.6 + w.rng.next() * 1.6;
          shoot(w, e, 'orb', w.aim(e.x, e.z), 14.5, 13, 0.38);
          muzzle(w, e, 'orb', 0.7);
        }
      }
      return;
    }
    // No path: a hunter from a Brood. Fans out first, then dives at the player.
    e.y = damp(e.y, 0, 4, dt);
    const homing = e.age > 0.5 && e.z < w.player.z - 4;
    if (homing && w.player.alive) facePlayer(w, e, 2.3, dt);
    const v = lerp(9, 19, clamp01((e.age - 0.3) * 0.9));
    e.x -= Math.sin(e.heading) * v * dt;
    e.z -= Math.cos(e.heading) * v * dt;
  },

  dart(w, e, dt) {
    switch (e.state) {
      case 0:
        if (flyIn(e, 1.05)) {
          e.state = 1;
          e.timer = 0;
        }
        facePlayer(w, e, 5, dt);
        break;
      case 1: {
        // Aims for a moment, then locks its course so the player has a chance to dodge.
        e.timer += dt * tempo(w, e);
        e.charge = clamp01(e.timer / 0.85);
        if (e.timer < 0.55) facePlayer(w, e, 5.5, dt);
        e.x += Math.sin(e.age * 90) * 0.03 * e.charge;
        if (e.timer >= 0.85) {
          e.state = 2;
          e.speed = 14;
          w.emit({ t: 'dartRush', x: e.x, z: e.z });
        }
        break;
      }
      default:
        e.charge = damp(e.charge, 0.6, 4, dt);
        e.speed = damp(e.speed, 56, 6, dt);
        e.x -= Math.sin(e.heading) * e.speed * dt;
        e.z -= Math.cos(e.heading) * e.speed * dt;
    }
  },

  hornet(w, e, dt) {
    if (e.state === 0) {
      facePlayer(w, e, 4, dt);
      if (flyIn(e, 1.35)) {
        e.state = 1;
        e.a = e.age;
        e.fireT = 0.35 + w.rng.next() * 0.9;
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
      if (e.burst <= 0) e.burst = e.elite ? 5 : 3;
      const h = w.aim(e.x, e.z, 0.12);
      if (e.elite) {
        shoot(w, e, 'orb', h - 0.12, 17.5, 15);
        shoot(w, e, 'orb', h + 0.12, 17.5, 15);
      } else {
        shoot(w, e, 'orb', h, 17.5, 15);
      }
      muzzle(w, e, 'orb');
      e.burst--;
      e.fireT = e.burst > 0 ? 0.12 : 1.9 + w.rng.next() * 0.5;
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
      const n = e.elite ? 7 : 5;
      const base = w.aim(e.x, e.z);
      for (let i = 0; i < n; i++) shoot(w, e, 'shard', base + (i - (n - 1) / 2) * 0.27, 13.5, 14, 0.4);
      muzzle(w, e, 'shard', 1.2);
      e.fireT = 1.75 + w.rng.next() * 0.4;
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
      e.fireT = e.elite ? 0.62 : 0.95;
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
    const n = 12;
    const start = w.rng.next() * Math.PI;
    for (let i = 0; i < n; i++) shoot(w, e, 'shard', start + (i / n) * Math.PI * 2, 11.5, 13, 0.36);
    w.emit({ t: 'mineBlast', x: e.x, z: e.z });
    e.dead = true;
    lightMines(w, e.x, e.z);
  },

  needle(w, e, dt) {
    if (e.state === 0) {
      facePlayer(w, e, 4, dt);
      if (flyIn(e, 1.5)) {
        e.state = 1;
        e.timer = 0.35;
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
      const warm = 1.15 / tempo(w, e);
      const id = e.id;
      w.spawnBeam({
        x: e.x,
        z: e.z,
        heading: e.heading,
        width: e.elite ? 1 : 0.7,
        warm,
        live: 0.42,
        dmg: 32,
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
      if (e.burst >= 4) {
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
      const n = e.elite ? 5 : 3;
      for (let i = 0; i < n; i++) shoot(w, e, 'heavy', e.heading + (i - (n - 1) / 2) * 0.24, 11.5, 24, 0.72);
      muzzle(w, e, 'heavy', 1.6);
      e.fireT = 2.2;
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
      for (let i = 0; i < 4; i++) {
        w.spawnEnemy('mite', e.x + side * 3.2, e.z + 0.5 + i * 0.4, {
          heading: Math.PI + side * (0.5 + i * 0.34),
          y: -0.6,
        });
      }
      w.emit({ t: 'launch', x: e.x, z: e.z });
      e.fireT = 3.7;
    }
    if (e.b <= 0 && canFire(w, e)) {
      const n = 15;
      const gap = w.rng.next();
      for (let i = 0; i < n; i++) shoot(w, e, 'orb', ((i + gap) / n) * Math.PI * 2, 11, 16);
      muzzle(w, e, 'orb', 2);
      e.b = 4.4;
    }
  },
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
    if (!e.dead) BEHAVIOUR[e.kind](w, e, dt);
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
