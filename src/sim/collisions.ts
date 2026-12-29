import { distSqToSegment } from '@/core/math';
import { ENEMIES, FIRE, ROCKS } from '@/content/enemies';
import { BEE, LANCE, MISSILE, NOVA } from '@/content/weapons';
import { beamBurning } from './beams';
import { damagePart } from './bossKit';
import { rankOf } from './cards';
import { farSize, GRAZE_DISTANCE, HIT_HEIGHT } from './config';
import { damageEnemy, damageRock, splash } from './damage';
import { fireRate, shoot } from './guns';
import { chargeOverdrive, damagePlayer } from './player';
import { answerHits, nearMiss, spill, STAR } from './powers';
import { turnBlade } from './shots';
import { nearest, strike, targetsOf, distanceTo, type Target } from './targets';
import type { BossPart, FriendlyShot, Shot, ThreatId } from './types';
import type { World } from './world';

/** Overdrive for every shot that a dash breaks. */
const DASH_CHARGE = 0.022;
/** Every so many shots that a Nova wipes away leave a crystal. */
const NOVA_SALVAGE = 4;

export const resolveCollisions = (w: World, dt: number): void => {
  friendlyShots(w);
  lance(w, dt);
  nova(w);
  if (w.player.alive && w.phase === 'fight') {
    if (w.player.starT > 0) ram(w, dt);
    else {
      if (w.stillT > 0) sweepUp(w, 0.4);
      else {
        // A dash breaks what it flies through, and takes the light with it.
        if (w.player.dashSafe > 0) sweepUp(w, 0.7, DASH_CHARGE);
        hostileShots(w);
        beams(w);
      }
      bodies(w);
    }
    answerHits(w);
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
  const { friendly } = w;
  for (let i = friendly.count - 1; i >= 0; i--) {
    const s = friendly.items[i]!;
    const hit = firstHit(w, s);
    if (!hit) continue;
    const { target, r } = hit;
    const x = surfaceX(s, target.it.x, r);
    const z = surfaceZ(s, target.it.z, r);
    if (target.kind === 'part' && target.it.state !== 'open') {
      w.emit({ t: 'hit', surface: 'armor', shot: s.kind as FriendlyShot, x, y: 0, z });
      // Armour stops everything, but a blade comes back.
      if (s.kind === 'disc') {
        if (!s.turned) turnBlade(s);
        s.hits.push(target.it.id);
        continue;
      }
      s.pierce = 0;
    } else strike(w, target, s.dmg, s.kind as FriendlyShot, x, z, { burn: s.burn });

    if (s.aimed && s.hits.length === 0) w.stats.hits++;
    if (s.kind === 'missile') splash(w, s.x, s.z, MISSILE.splash, s.dmg * 0.5);
    if (s.split > 0) breakUp(w, s, target.it.id);
    s.hits.push(target.it.id);
    if (s.kind === 'disc' || s.kind === 'slug') spill(w, x, z, s.hits, s.dmg * 0.5);
    if (s.pierce > 0) s.pierce--;
    else if (s.jumps === 0 || !jumpOn(w, s)) friendly.free(i);
  }
};

/** Ricochet: the shot turns around to the nearest thing it has not hit yet. */
const jumpOn = (w: World, s: Shot): boolean => {
  const t = nearest(w, s.x, s.z, 18, { skip: s.hits });
  if (!t) return false;
  s.jumps--;
  s.dmg *= 0.65;
  s.life = Math.max(s.life, 0.6);
  if (s.kind === 'swarm') {
    s.target = t.it.id;
    return true;
  }
  const speed = Math.hypot(s.vx, s.vz);
  s.heading = s.pheading = Math.atan2(s.x - t.it.x, s.z - t.it.z);
  s.vx = -Math.sin(s.heading) * speed;
  s.vz = -Math.cos(s.heading) * speed;
  return true;
};

/** What a shot runs into in this step: ships first, then rocks, then the boss. `r` is the size it was hit at. */
const firstHit = (w: World, s: Shot): { target: Target; r: number } | null => {
  const { enemies, rocks, boss } = w;
  for (let j = enemies.count - 1; j >= 0; j--) {
    const it = enemies.items[j]!;
    if (it.dead || Math.abs(it.y) > HIT_HEIGHT || s.hits.includes(it.id)) continue;
    // An active shield is a little larger than the ship.
    const r = it.r * farSize(it.z) * (it.shield > 0 ? 1.25 : 1);
    if (touches(s, it.x, it.z, r)) return { target: { kind: 'enemy', it }, r };
  }
  for (let j = rocks.count - 1; j >= 0; j--) {
    const it = rocks.items[j]!;
    const r = it.r * farSize(it.z);
    if (it.hp > 0 && !s.hits.includes(it.id) && touches(s, it.x, it.z, r)) return { target: { kind: 'rock', it }, r };
  }
  const part = boss?.state === 'fight' ? firstPartHit(boss.parts, s) : null;
  return part && { target: { kind: 'part', it: part }, r: part.r };
};

/** A Locust: small ones fly on in all directions and look for somebody else. */
const breakUp = (w: World, s: Shot, hitId: number): void => {
  for (let i = 0; i < s.split; i++) {
    shoot(w, {
      kind: 'swarm',
      x: s.x,
      z: s.z,
      heading: s.heading + (i - (s.split - 1) / 2) * 1.5,
      speed: 30,
      dmg: s.dmg * BEE.piece,
      life: 1.1,
      r: 0.35,
      hits: [hitId],
    });
  }
};

const firstPartHit = (parts: BossPart[], s: Shot): BossPart | null => {
  let best: BossPart | null = null;
  for (const part of parts) {
    if (part.state === 'dead' || part.state === 'hidden' || s.hits.includes(part.id)) continue;
    if (Math.abs(part.y) > 3 || !touches(s, part.x, part.z, part.r)) continue;
    // Weak spots win over the armour next to them, so a good shot always counts.
    if (!best || (part.state === 'open' && best.state !== 'open') || (part.state === best.state && part.z > best.z)) {
      best = part;
    }
  }
  return best;
};

const lance = (w: World, dt: number): void => {
  const p = w.player;
  const beam = p.lance;
  if (!beam.active) {
    beam.hitting = false;
    beam.len = 0;
    return;
  }
  const level = LANCE[p.level - 1]!;
  const dmg = level.dps * p.stats.damage * fireRate(p) * dt;
  const inBeam = (x: number, z: number, r: number): boolean =>
    z < p.z - 1 && z > -60 && Math.abs(x - p.x) < r * 0.92 + level.width * 0.5;

  const targets: Target[] = [];
  const { enemies, rocks, boss } = w;
  for (let i = 0; i < enemies.count; i++) {
    const it = enemies.items[i]!;
    if (!it.dead && Math.abs(it.y) <= HIT_HEIGHT && inBeam(it.x, it.z, it.r * farSize(it.z)))
      targets.push({ kind: 'enemy', it });
  }
  for (let i = 0; i < rocks.count; i++) {
    const it = rocks.items[i]!;
    if (it.hp > 0 && inBeam(it.x, it.z, it.r * farSize(it.z))) targets.push({ kind: 'rock', it });
  }
  if (boss && boss.state === 'fight') {
    for (const it of boss.parts) {
      if (it.state === 'dead' || it.state === 'hidden' || Math.abs(it.y) > 3) continue;
      if (inBeam(it.x, it.z, it.r)) targets.push({ kind: 'part', it });
    }
  }

  targets.sort((a, b) => b.it.z - a.it.z);
  // Sparks and hit events at 15 per second are plenty.
  const quiet = Math.floor(w.time * 15) === Math.floor((w.time - dt) * 15);
  beam.len = 74;
  beam.hitting = targets.length > 0;
  let left = level.pierce + rankOf(p, 'heavy') * 2;
  // Drops of light that jump on, five times per second.
  const first = targets[0]?.it;
  if (first && Math.floor(w.time * 5) !== Math.floor((w.time - dt) * 5)) {
    spill(w, p.x, first.z, [first.id], (dmg / dt) * 0.1);
  }
  for (const t of targets) {
    const { z, r } = t.it;
    const stops = t.kind === 'part' || (t.kind === 'enemy' && t.it.shield > 0);
    if (t.kind === 'part' && t.it.state !== 'open') {
      if (!quiet) w.emit({ t: 'hit', surface: 'armor', shot: 'lance', x: p.x, y: 0, z: z + r * 0.8 });
    } else strike(w, t, dmg, 'lance', p.x, z + r * 0.8, { quiet });
    if ((stops && !level.unstoppable) || --left <= 0) {
      beam.len = p.z - (z + r * 0.7);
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
    // What was meant to hit the ship is worth something now.
    if (++n.swept % NOVA_SALVAGE === 0) w.spawnPickup('salvage', s.x, s.z);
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

/** Shots the ship flies through without harm: they break. */
const sweepUp = (w: World, extra: number, charge = 0): void => {
  const { hostile, player: p } = w;
  for (let i = hostile.count - 1; i >= 0; i--) {
    const s = hostile.items[i]!;
    if (Math.hypot(s.x - p.x, s.z - p.z) > s.r + p.stats.bodyR + extra) continue;
    w.score.add(w, 20);
    w.emit({ t: 'eaten', x: s.x, z: s.z });
    if (charge > 0) chargeOverdrive(w, charge);
    hostile.free(i);
  }
};

/** Made of light, the ship is the weapon. */
const ram = (w: World, dt: number): void => {
  const { player: p } = w;
  sweepUp(w, 1.2);
  const quiet = Math.floor(w.time * 15) === Math.floor((w.time - dt) * 15);
  for (const t of targetsOf(w)) {
    if (distanceTo(t, p.x, p.z) > p.stats.bodyR + 0.8) continue;
    const dps = t.kind === 'part' ? STAR.boss : STAR.dps;
    strike(w, t, dps * dt, 'missile', (t.it.x + p.x) / 2, (t.it.z + p.z) / 2, { quiet });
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
    // The way it came in this step counts too, or a very fast one would be past the ship already.
    if (Math.abs(dx) > near + Math.abs(s.x - s.px) || Math.abs(dz) > near + Math.abs(s.z - s.pz)) continue;
    const d = distSqToSegment(p.x, p.z, s.px, s.pz, s.x, s.z);
    if (d < reach * reach) {
      const v = Math.hypot(s.vx, s.vz) || 1;
      if (damagePlayer(w, s.dmg, s.vx / v, s.vz / v, s.by)) {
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
      nearMiss(w);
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
      damagePlayer(w, b.dmg, dx, dz, b.by);
      if (!p.alive) return;
    }
  }
};

const bodies = (w: World): void => {
  const { player: p, enemies, rocks, boss } = w;
  const crash = (x: number, z: number, r: number, dmg: number, by: ThreatId): boolean => {
    const reach = r * 0.82 + p.stats.bodyR * 0.72;
    const dx = p.x - x;
    const dz = p.z - z;
    if (dx * dx + dz * dz > reach * reach) return false;
    const d = Math.hypot(dx, dz) || 1;
    if (!damagePlayer(w, dmg, dx / d, dz / d, by)) return false;
    // Knock the ship away from what it ran into.
    p.vx += (dx / d) * 24;
    p.vz += (dz / d) * 24;
    return true;
  };
  for (let i = enemies.count - 1; i >= 0 && p.alive; i--) {
    const e = enemies.items[i]!;
    if (e.dead || Math.abs(e.y) > HIT_HEIGHT) continue;
    if (crash(e.x, e.z, e.r, ENEMIES[e.kind].contact, e.kind)) damageEnemy(w, e, 90, 'missile', e.x, e.z);
  }
  for (let i = rocks.count - 1; i >= 0 && p.alive; i--) {
    const r = rocks.items[i]!;
    if (r.hp <= 0) continue;
    if (crash(r.x, r.z, r.r, ROCKS[r.size]!.contact, r.by)) damageRock(w, r, 130, 'missile', r.x, r.z);
  }
  if (boss && boss.state === 'fight') {
    for (const part of boss.parts) {
      if (!p.alive) return;
      if (part.state === 'dead' || part.state === 'hidden' || Math.abs(part.y) > 2) continue;
      crash(part.x, part.z, part.r, FIRE.beam, boss.kind);
    }
  }
};

const removeBrokenRocks = (w: World): void => {
  const { rocks } = w;
  for (let i = rocks.count - 1; i >= 0; i--) if (rocks.items[i]!.hp <= 0) rocks.free(i);
};
