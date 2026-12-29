import { ENEMIES, ROCKS } from '@/content/enemies';
import { damagePart } from './bossKit';
import type { SimEvent, Surface } from './events';
import { chargeOverdrive } from './player';
import { afterKill } from './powers';
import type { Enemy, Rock } from './types';
import type { World } from './world';

type HitShot = Extract<SimEvent, { t: 'hit' }>['shot'];

const hitEvent = (w: World, surface: Surface, shot: HitShot, x: number, z: number): void =>
  w.emit({ t: 'hit', surface, shot, x, y: 0, z });

/** Hurts an enemy. `quiet` skips the spark event, for damage that is applied every step. */
export const damageEnemy = (
  w: World,
  e: Enemy,
  dmg: number,
  shot: HitShot,
  x: number,
  z: number,
  quiet = false,
): void => {
  if (e.dead) return;
  e.flash = 1;
  if (e.shield > 0) {
    e.shield -= dmg * (shot === 'missile' || shot === 'swarm' ? 2.5 : 1);
    if (!quiet) hitEvent(w, 'shield', shot, x, z);
    if (e.shield <= 0) {
      e.shield = 0;
      e.shieldDown = 5.5;
      w.emit({ t: 'shieldBreak', x: e.x, z: e.z, r: e.r });
    }
    return;
  }
  e.hp -= dmg;
  if (!quiet) hitEvent(w, 'hull', shot, x, z);
  if (e.hp <= 0) killEnemy(w, e);
};

export const killEnemy = (w: World, e: Enemy): void => {
  if (e.dead) return;
  e.dead = true;
  const def = ENEMIES[e.kind];
  const score = w.score.kill(w, def.score * (e.elite ? 2 : 1));
  if (e.kind !== 'mine') w.stats.kills++;
  // Mines come in dozens, so one alone is worth very little.
  chargeOverdrive(w, e.kind === 'mine' ? 0.006 : 0.012 + def.threat * 0.011);
  w.emit({
    t: 'kill',
    enemy: e.kind,
    elite: e.elite,
    x: e.x,
    z: e.z,
    vx: (e.x - e.px) * 120,
    vz: (e.z - e.pz) * 120,
    r: e.r,
    score,
    mult: w.score.multiplier,
  });
  if (def.salvage > 0) w.loot.salvage(e.x, e.z, def.salvage * (e.elite ? 2 : 1));
  if (def.drop > 0) w.loot.roll(e.x, e.z, def.drop, e.elite || def.drop >= 1);
  if (e.kind === 'hydra') hatch(w, e);
  afterKill(w, e);
  // A mine that is shot down hurts everything around it.
  if (e.kind === 'mine') splash(w, e.x, e.z, FUSE_RADIUS, 70);
};

/** Three heads, three Darts. They get away from the wreck first and then rush one after the other. */
const hatch = (w: World, e: Enemy): void => {
  for (const [i, side] of [-1, 1, 0].entries()) {
    const x = Math.max(-17, Math.min(17, e.x + side * 7.5));
    w.spawnEnemy('dart', e.x, e.z, { hx: x, hz: e.z - (side === 0 ? 5 : 1), elite: e.elite, b: i * 0.3 });
  }
};

export const damageRock = (
  w: World,
  rock: Rock,
  dmg: number,
  shot: HitShot,
  x: number,
  z: number,
  quiet = false,
): void => {
  if (rock.hp <= 0) return;
  rock.flash = 1;
  rock.hp -= dmg;
  if (!quiet) hitEvent(w, 'rock', shot, x, z);
  if (rock.hp <= 0) breakRock(w, rock);
};

/** A rock that breaks this close to the ship goes up in dust. Nobody can dodge what flies off right in front of them. */
const DUST = 13;

/** The shot splits the rock, so the pieces fly off to both sides, and never faster than one can follow. */
const split = (w: World, rock: Rock): void => {
  const { pieces } = ROCKS[rock.size]!;
  const { player: p, rng } = w;
  const room = Math.hypot(rock.x - p.x, rock.z - p.z);
  if (!pieces || room - rock.r < DUST) return;
  const along = Math.sign(rock.vz) || 1;
  for (let i = 0; i < pieces.count; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    // Big pieces need more room than small ones to clear the way of the ship.
    const out = side * (6.5 + pieces.size * 2.2 + rng.range(0, 3));
    const v = Math.min(Math.abs(rock.vz) * rng.range(0.55, 0.8), (room - rock.r) * 0.75);
    w.spawnRock(
      pieces.size,
      rock.x + side * rock.r * 0.5,
      rock.z + rng.range(-0.3, 0.3) * rock.r,
      rock.vx * 0.5 + out,
      along * Math.max(3, v),
    );
  }
};

export const breakRock = (w: World, rock: Rock): void => {
  rock.hp = 0;
  const def = ROCKS[rock.size]!;
  const score = w.score.kill(w, def.score * (rock.rich ? 2 : 1));
  w.stats.rocks++;
  chargeOverdrive(w, 0.006 + rock.size * 0.008);
  w.emit({
    t: 'rockBreak',
    size: rock.size,
    x: rock.x,
    z: rock.z,
    vx: rock.vx,
    vz: rock.vz,
    rich: rock.rich,
    score,
  });
  split(w, rock);
  if (def.salvage > 0) w.loot.salvage(rock.x, rock.z, rock.rich ? 9 : def.salvage);
  w.loot.roll(rock.x, rock.z, 0.015 + rock.size * 0.02, rock.rich);
};

/** Mines set each other off, but not all at once: the fire runs along like on a fuse. */
export const MINE_LIT = 2;
const FUSE_RADIUS = 4.2;
const lightMine = (e: Enemy): void => {
  if (e.state === MINE_LIT) return;
  e.state = MINE_LIT;
  e.timer = 0.06;
  e.charge = 1;
};

/** Lights every mine next to one that went off by itself. */
export const lightMines = (w: World, x: number, z: number): void => {
  for (let i = 0; i < w.enemies.count; i++) {
    const e = w.enemies.items[i]!;
    if (e.kind === 'mine' && !e.dead && Math.abs(e.y) <= 2 && Math.hypot(e.x - x, e.z - z) < FUSE_RADIUS + e.r)
      lightMine(e);
  }
};

/** Damage around a point, weaker towards the edge. */
export const splash = (w: World, x: number, z: number, radius: number, dmg: number): void => {
  w.emit({ t: 'splash', x, z, r: radius });
  const { enemies, rocks, boss } = w;
  const falloff = (tx: number, tz: number, r: number): number => {
    const d = Math.max(0, Math.hypot(tx - x, tz - z) - r);
    return d >= radius ? 0 : dmg * (1 - (d / radius) * 0.7);
  };
  for (let i = enemies.count - 1; i >= 0; i--) {
    const e = enemies.items[i]!;
    if (e.dead || Math.abs(e.y) > 2) continue;
    const amount = falloff(e.x, e.z, e.r);
    if (amount <= 0) continue;
    if (e.kind === 'mine') lightMine(e);
    else damageEnemy(w, e, amount, 'missile', e.x, e.z, true);
  }
  for (let i = rocks.count - 1; i >= 0; i--) {
    const r = rocks.items[i]!;
    const amount = falloff(r.x, r.z, r.r);
    if (amount > 0) damageRock(w, r, amount, 'missile', r.x, r.z, true);
  }
  if (boss && boss.state === 'fight') {
    for (const part of boss.parts) {
      if (part.state !== 'open') continue;
      const amount = falloff(part.x, part.z, part.r);
      if (amount > 0) damagePart(w, boss, part, amount * 0.6);
    }
  }
};
