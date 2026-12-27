import { clamp } from '@/core/math';
import { ARENA } from './config';
import type { PlayerInput } from './types';
import type { World } from './world';

const LOOK_AHEAD = [0.08, 0.18, 0.3, 0.45, 0.65] as const;
const DIRECTIONS = 12;
const REACH = [3, 7] as const;

export const idleInput = (): PlayerInput => ({
  moveX: 0,
  moveZ: 0,
  target: null,
  fire: false,
  dash: false,
  nova: false,
  overdrive: false,
});

/**
 * Autopilot. It plays the demo behind the title screen, and in the tests it proves that every
 * sector can be finished.
 *
 * It looks at a set of places it could fly to, estimates how dangerous the way there is,
 * and takes the cheapest one. It only uses what a player can see.
 */
export class Bot {
  readonly input = idleInput();
  private cooldown = 0;
  private bestX = 0;
  private bestZ = 2;

  /** `skill` from 0 to 1 changes how often it thinks and how far it keeps away from danger. */
  constructor(private readonly skill = 1) {}

  think(w: World): PlayerInput {
    const { input } = this;
    input.dash = false;
    input.nova = false;
    input.overdrive = false;
    if (this.cooldown-- > 0) return input;
    this.cooldown = Math.round(4 + (1 - this.skill) * 14);

    const p = w.player;
    const goal = this.chooseGoal(w);
    let best = Infinity;
    let danger = 0;
    const consider = (x: number, z: number): void => {
      const cx = clamp(x, -ARENA.halfW, ARENA.halfW);
      const cz = clamp(z, ARENA.minZ + 6, ARENA.maxZ);
      const d = this.dangerOnTheWay(w, cx, cz);
      const cost = d * 60 + Math.abs(cx - goal.x) * 0.5 + Math.abs(cz - goal.z) * 0.38;
      if (cost < best) {
        best = cost;
        danger = d;
        this.bestX = cx;
        this.bestZ = cz;
      }
    };
    consider(p.x, p.z);
    consider(goal.x, goal.z);
    for (const reach of REACH) {
      for (let i = 0; i < DIRECTIONS; i++) {
        const a = (i / DIRECTIONS) * Math.PI * 2;
        consider(p.x + Math.cos(a) * reach, p.z + Math.sin(a) * reach);
      }
    }

    const dx = this.bestX - p.x;
    const dz = this.bestZ - p.z;
    const len = Math.hypot(dx, dz);
    const push = len > 0.25 ? Math.min(1, len / 1.4) / len : 0;
    input.moveX = dx * push;
    input.moveZ = dz * push;
    input.target = null;
    input.fire = w.phase === 'fight';
    input.dash = danger > 0.9 && p.dashCd <= 0 && this.skill > 0.4;
    input.nova = p.nova > 0 && (danger > 2.2 || (danger > 0.9 && p.hull < p.stats.hull * 0.45));
    input.overdrive = p.overdrive >= 1 && (w.enemies.count > 3 || w.boss !== null);
    return input;
  }

  private chooseGoal(w: World): { x: number; z: number } {
    const p = w.player;
    let x = 0;
    let best = Infinity;
    const { enemies, rocks, pickups, boss } = w;
    if (boss && boss.state === 'fight') {
      for (const part of boss.parts) {
        if (part.state !== 'open' || Math.abs(part.y) > 2) continue;
        const cost = Math.abs(part.x - p.x);
        if (cost < best) {
          best = cost;
          x = part.x;
        }
      }
    }
    for (let i = 0; i < enemies.count; i++) {
      const e = enemies.items[i]!;
      if (e.dead || Math.abs(e.y) > 2 || e.z > p.z - 6 || e.z < -58) continue;
      const cost = Math.abs(e.x - p.x) + (e.z + 40) * -0.05 + (e.kind === 'mine' ? 8 : 0);
      if (cost < best) {
        best = cost;
        x = e.x + e.vx * 0.2;
      }
    }
    if (best === Infinity) {
      for (let i = 0; i < rocks.count; i++) {
        const r = rocks.items[i]!;
        if (r.z > p.z - 6) continue;
        const cost = Math.abs(r.x - p.x);
        if (cost < best) {
          best = cost;
          x = r.x;
        }
      }
    }
    let z = 3;
    for (let i = 0; i < pickups.count; i++) {
      const item = pickups.items[i]!;
      if (item.kind === 'salvage' && item.life < 6) continue;
      const d = Math.hypot(item.x - p.x, item.z - p.z);
      if (item.kind !== 'salvage' && d < 24 && item.z > -26) {
        return { x: item.x, z: Math.max(item.z, ARENA.minZ + 6) };
      }
    }
    if (p.weapon === 'scatter' && boss) z = -6;
    return { x: clamp(x, -ARENA.halfW, ARENA.halfW), z };
  }

  private dangerOnTheWay(w: World, tx: number, tz: number): number {
    const p = w.player;
    const speed = p.stats.speed;
    const margin = 0.35 + this.skill * 0.75;
    const dx = tx - p.x;
    const dz = tz - p.z;
    const dist = Math.hypot(dx, dz) || 1;
    let total = 0;

    for (const t of LOOK_AHEAD) {
      const k = Math.min(1, (speed * t) / dist);
      const x = p.x + dx * k;
      const z = p.z + dz * k;
      const ht = t * w.hostileScale;
      const near = (ox: number, oz: number, r: number): void => {
        const ex = ox - x;
        const ez = oz - z;
        if (ex > r || ex < -r || ez > r || ez < -r) return;
        const d = Math.sqrt(ex * ex + ez * ez);
        if (d < r) total += (1 - d / r) * (1.25 - t);
      };
      const { hostile, rocks, enemies, beams, boss } = w;
      for (let i = 0; i < hostile.count; i++) {
        const s = hostile.items[i]!;
        near(s.x + s.vx * ht, s.z + s.vz * ht, s.r + p.stats.hitR + margin);
      }
      for (let i = 0; i < rocks.count; i++) {
        const r = rocks.items[i]!;
        near(r.x + r.vx * ht, r.z + r.vz * ht, r.r + p.stats.bodyR + margin);
      }
      for (let i = 0; i < enemies.count; i++) {
        const e = enemies.items[i]!;
        if (Math.abs(e.y) > 3) continue;
        const vx = (e.x - e.px) * 120;
        const vz = (e.z - e.pz) * 120;
        near(e.x + vx * t, e.z + vz * t, e.r + p.stats.bodyR + margin + (e.kind === 'mine' ? 3.6 : 0));
      }
      if (boss)
        for (const part of boss.parts) if (part.state !== 'dead') near(part.x, part.z, part.r + p.stats.bodyR + 1.4);
      for (let i = 0; i < beams.count; i++) {
        const b = beams.items[i]!;
        const until = b.warm - b.age;
        if (until > t + 0.35) continue;
        const bx = -Math.sin(b.heading);
        const bz = -Math.cos(b.heading);
        const along = (x - b.x) * bx + (z - b.z) * bz;
        if (along < 0 || along > b.len) continue;
        const off = Math.abs((x - b.x) * bz - (z - b.z) * bx);
        const reach = b.width * 0.5 + p.stats.hitR + margin * 0.8;
        if (off < reach) total += (1.3 - off / reach) * 1.4;
      }
    }
    // Corners are traps.
    if (Math.abs(tx) > ARENA.halfW - 2) total += 0.05;
    return total;
  }
}
