import { distSqToSegment } from '@/core/math';
import { ENEMIES, ROCKS } from '@/content/enemies';
import { LANCE, MISSILE, NOVA, OVERDRIVE } from '@/content/weapons';
import { beamBurning } from './beams';
import { damagePart } from './bossKit';
import { GRAZE_DISTANCE, HIT_HEIGHT } from './config';
import { damageEnemy, damageRock, splash } from './damage';
import { chargeOverdrive, damagePlayer } from './player';
import type { BossPart, Shot } from './types';
import type { World } from './world';

export const resolveCollisions = (w: World, dt: number): void => {
  friendlyShots(w);
  lance(w, dt);
  nova(w);
  if (w.player.alive && w.phase === 'fight') {
    hostileShots(w);
    beams(w);
    bodies(w);
  }
  removeBrokenRocks(w);
};

const touches = (s: Shot, x: number, z: number, r: number): boolean => {
  const reach = s.r + r;
  if (Math.abs(x - s.x) > reach + 1 || Math.abs(z - s.z) > reach + 1) return false;
  return distSqToSegment(x, z, s.px, s.pz, s.x, s.z) < reach * reach;
};

/** Pushes the spark out to the surface that faces the shot. */
const surfaceX = (s: Shot, x: number, r: number): number => x + Math.max(-1, Math.min(1, (s.x - x) / r)) * r * 0.85;
const surfaceZ = (s: Shot, z: number, r: number): number => z + Math.max(-1, Math.min(1, (s.pz - z) / r)) * r * 0.85;

const friendlyShots = (w: World): void => {
  const { friendly, enemies, rocks, boss, stats } = w;
  const isAimed = (s: Shot): boolean => s.kind === 'bolt' || s.kind === 'pellet';

  for (let i = friendly.count - 1; i >= 0; i--) {
    const s = friendly.items[i]!;
    let hitId = 0;

    for (let j = enemies.count - 1; j >= 0 && !hitId; j--) {
      const e = enemies.items[j]!;
      if (e.dead || e.id === s.lastHit || Math.abs(e.y) > HIT_HEIGHT) continue;
      // An active shield is a little larger than the ship.
      const r = e.shield > 0 ? e.r * 1.25 : e.r;
      if (!touches(s, e.x, e.z, r)) continue;
      hitId = e.id;
      damageEnemy(w, e, s.dmg, s.kind as 'bolt', surfaceX(s, e.x, r), surfaceZ(s, e.z, r));
    }
    for (let j = rocks.count - 1; j >= 0 && !hitId; j--) {
      const r = rocks.items[j]!;
      if (r.hp <= 0 || r.id === s.lastHit || !touches(s, r.x, r.z, r.r)) continue;
      hitId = r.id;
      damageRock(w, r, s.dmg, s.kind as 'bolt', surfaceX(s, r.x, r.r), surfaceZ(s, r.z, r.r));
    }
    if (!hitId && boss && boss.state === 'fight') {
      const part = firstPartHit(boss.parts, s);
      if (part) {
        hitId = part.id;
        const x = surfaceX(s, part.x, part.r);
        const z = surfaceZ(s, part.z, part.r);
        const open = part.state === 'open';
        w.emit({ t: 'hit', surface: open ? 'hull' : 'armor', shot: s.kind as 'bolt', x, y: 0, z });
        if (open) damagePart(w, boss, part, s.dmg);
        else s.pierce = 0;
      }
    }

    if (!hitId) continue;
    if (isAimed(s)) stats.hits++;
    if (s.kind === 'missile') splash(w, s.x, s.z, MISSILE.splash, s.dmg * 0.5);
    if (s.pierce > 0) {
      s.pierce--;
      s.lastHit = hitId;
    } else {
      friendly.free(i);
    }
  }
};

const firstPartHit = (parts: BossPart[], s: Shot): BossPart | null => {
  let best: BossPart | null = null;
  for (const part of parts) {
    if (part.state === 'dead' || part.state === 'hidden' || part.id === s.lastHit) continue;
    if (Math.abs(part.y) > 3 || !touches(s, part.x, part.z, part.r)) continue;
    // Weak spots win over the armour next to them, so a good shot always counts.
    if (!best || (part.state === 'open' && best.state !== 'open') || (part.state === best.state && part.z > best.z)) {
      best = part;
    }
  }
  return best;
};

interface BeamTarget {
  z: number;
  r: number;
  apply: (tick: boolean) => void;
  blocks: boolean;
}

const lance = (w: World, dt: number): void => {
  const p = w.player;
  const beam = p.lance;
  if (!beam.active) {
    beam.hitting = false;
    beam.len = 0;
    return;
  }
  const level = LANCE[p.level - 1]!;
  const rate = p.stats.fireRate * (p.overdriveT > 0 ? OVERDRIVE.fireRate : 1);
  const dmg = level.dps * p.stats.damage * rate * dt;
  const inBeam = (x: number, z: number, r: number): boolean =>
    z < p.z - 1 && z > -60 && Math.abs(x - p.x) < r * 0.92 + level.width * 0.5;

  const targets: BeamTarget[] = [];
  const { enemies, rocks, boss } = w;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i]!;
    if (e.dead || Math.abs(e.y) > HIT_HEIGHT || !inBeam(e.x, e.z, e.r)) continue;
    targets.push({
      z: e.z,
      r: e.r,
      blocks: e.shield > 0,
      apply: (tick) => damageEnemy(w, e, dmg, 'lance', p.x, e.z + e.r * 0.8, !tick),
    });
  }
  for (let i = 0; i < rocks.count; i++) {
    const r = rocks.items[i]!;
    if (r.hp <= 0 || !inBeam(r.x, r.z, r.r)) continue;
    targets.push({
      z: r.z,
      r: r.r,
      blocks: false,
      apply: (tick) => damageRock(w, r, dmg, 'lance', p.x, r.z + r.r * 0.8, !tick),
    });
  }
  if (boss && boss.state === 'fight') {
    for (const part of boss.parts) {
      if (part.state === 'dead' || part.state === 'hidden' || Math.abs(part.y) > 3) continue;
      if (!inBeam(part.x, part.z, part.r)) continue;
      const open = part.state === 'open';
      targets.push({
        z: part.z,
        r: part.r,
        blocks: true,
        apply: (tick) => {
          if (tick) {
            w.emit({
              t: 'hit',
              surface: open ? 'hull' : 'armor',
              shot: 'lance',
              x: p.x,
              y: 0,
              z: part.z + part.r * 0.8,
            });
          }
          if (open) damagePart(w, boss, part, dmg);
        },
      });
    }
  }

  targets.sort((a, b) => b.z - a.z);
  // Sparks and hit events at 15 per second are plenty.
  const tick = Math.floor(w.time * 15) !== Math.floor((w.time - dt) * 15);
  beam.len = 74;
  beam.hitting = targets.length > 0;
  let left = level.pierce;
  for (const target of targets) {
    target.apply(tick);
    if (target.blocks || --left <= 0) {
      beam.len = p.z - (target.z + target.r * 0.7);
      break;
    }
  }
  beam.hitZ = p.z - beam.len;
};

const nova = (w: World): void => {
  const n = w.novaWave;
  if (!n.active) return;
  const reached = (x: number, z: number): boolean => {
    const dx = x - n.x;
    const dz = z - n.z;
    return dx * dx + dz * dz < n.r * n.r;
  };
  const dmg = NOVA.dmg * w.player.stats.novaDamage;
  const { hostile, enemies, rocks, boss } = w;
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    if (!reached(s.x, s.z)) continue;
    w.score.add(w, 5);
    hostile.free(i);
  }
  for (let i = enemies.count - 1; i >= 0; i--) {
    const e = enemies.items[i]!;
    if (e.dead || n.hit.has(e.id) || !reached(e.x, e.z)) continue;
    n.hit.add(e.id);
    e.shield = 0;
    if (e.shieldMax > 0) e.shieldDown = 5.5;
    damageEnemy(w, e, dmg, 'missile', e.x, e.z);
  }
  for (let i = rocks.count - 1; i >= 0; i--) {
    const r = rocks.items[i]!;
    if (r.hp <= 0 || n.hit.has(r.id) || !reached(r.x, r.z)) continue;
    n.hit.add(r.id);
    damageRock(w, r, dmg, 'missile', r.x, r.z);
  }
  if (boss && boss.state === 'fight') {
    for (const part of boss.parts) {
      if (part.state !== 'open' || n.hit.has(part.id) || !reached(part.x, part.z)) continue;
      n.hit.add(part.id);
      damagePart(w, boss, part, dmg * 1.6);
    }
  }
};

const hostileShots = (w: World): void => {
  const { hostile, player: p } = w;
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    const dx = s.x - p.x;
    const dz = s.z - p.z;
    const reach = s.r + p.stats.hitR;
    const near = reach + GRAZE_DISTANCE;
    if (Math.abs(dx) > near || Math.abs(dz) > near) continue;
    const d = distSqToSegment(p.x, p.z, s.px, s.pz, s.x, s.z);
    if (d < reach * reach) {
      const v = Math.hypot(s.vx, s.vz) || 1;
      if (damagePlayer(w, s.dmg, s.vx / v, s.vz / v)) {
        hostile.free(i);
        if (!p.alive) return;
        continue;
      }
    }
    if (!s.grazed && d < near * near) {
      s.grazed = true;
      w.stats.grazes++;
      w.score.add(w, 20 * w.score.multiplier);
      chargeOverdrive(w, 0.014);
      w.emit({ t: 'graze', x: s.x, z: s.z });
    }
  }
};

const beams = (w: World): void => {
  const p = w.player;
  for (let i = 0; i < w.beams.count; i++) {
    const b = w.beams.items[i]!;
    if (!beamBurning(b)) continue;
    const dx = -Math.sin(b.heading);
    const dz = -Math.cos(b.heading);
    const reach = b.width * 0.5 + p.stats.hitR;
    if (distSqToSegment(p.x, p.z, b.x, b.z, b.x + dx * b.len, b.z + dz * b.len) < reach * reach) {
      damagePlayer(w, b.dmg, dx, dz);
      if (!p.alive) return;
    }
  }
};

const bodies = (w: World): void => {
  const { player: p, enemies, rocks, boss } = w;
  const crash = (x: number, z: number, r: number, dmg: number): boolean => {
    const reach = r * 0.82 + p.stats.bodyR * 0.72;
    const dx = p.x - x;
    const dz = p.z - z;
    if (dx * dx + dz * dz > reach * reach) return false;
    const d = Math.hypot(dx, dz) || 1;
    if (!damagePlayer(w, dmg, dx / d, dz / d)) return false;
    // Knock the ship away from what it ran into.
    p.vx += (dx / d) * 24;
    p.vz += (dz / d) * 24;
    return true;
  };
  for (let i = enemies.count - 1; i >= 0 && p.alive; i--) {
    const e = enemies.items[i]!;
    if (e.dead || Math.abs(e.y) > HIT_HEIGHT) continue;
    if (crash(e.x, e.z, e.r, ENEMIES[e.kind].contact)) damageEnemy(w, e, 90, 'missile', e.x, e.z);
  }
  for (let i = rocks.count - 1; i >= 0 && p.alive; i--) {
    const r = rocks.items[i]!;
    if (r.hp <= 0) continue;
    if (crash(r.x, r.z, r.r, ROCKS[r.size]!.contact)) damageRock(w, r, 130, 'missile', r.x, r.z);
  }
  if (boss && boss.state === 'fight') {
    for (const part of boss.parts) {
      if (!p.alive) return;
      if (part.state === 'dead' || part.state === 'hidden' || Math.abs(part.y) > 2) continue;
      crash(part.x, part.z, part.r, 45);
    }
  }
};

const removeBrokenRocks = (w: World): void => {
  const { rocks } = w;
  for (let i = rocks.count - 1; i >= 0; i--) if (rocks.items[i]!.hp <= 0) rocks.free(i);
};
