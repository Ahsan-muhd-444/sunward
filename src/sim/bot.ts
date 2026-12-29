import { clamp } from '@/core/math';
import { rankOf } from './cards';
import { ARENA, LIMITS, STEP } from './config';
import { GATE_X } from './gates';
import type { Card, PlayerInput, PowerId } from './types';
import type { World } from './world';

const LOOK_AHEAD = [0.08, 0.18, 0.3, 0.45, 0.65] as const;
/** How far away the places are that it thinks about, and how many of them there are at this distance. */
const REACH = [
  [1.2, 6],
  [3, 10],
  [7, 8],
] as const;
/** Nobody flies along the edge of a beam without a reason. This is how much room a pilot likes to have. */
const ROOM = 1.3;

/** A wall without a gap is so close that a dash now ends behind it. */
const DASH_REACH = 7;

/** What the autopilot likes best. Everything else comes after these. */
const FAVOURITES: readonly PowerId[] = [
  'cells',
  'wings',
  'tempo',
  'wingmen',
  'burn',
  'rack',
  'heavy',
  'nanites',
  'focus',
  'rebirth',
  'storm',
  'moons',
];

export const idleInput = (): PlayerInput => ({
  moveX: 0,
  moveZ: 0,
  target: null,
  fire: false,
  dash: false,
  nova: false,
  overdrive: false,
  pick: 0,
});

/** What a pilot has decided: the place to be, and what to press. `at` is the step in which the hands do it. */
interface Order {
  at: number;
  x: number;
  z: number;
  fire: boolean;
  dash: boolean;
  nova: boolean;
  overdrive: boolean;
}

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
  private now = 0;
  private bestX = 0;
  private bestZ = 2;
  private order: Order = { at: 0, x: 0, z: 2, fire: false, dash: false, nova: false, overdrive: false };
  private readonly orders: Order[] = [];
  /** On which side of every beam the ship is, for the way that is being looked at. */
  private readonly sides = new Float32Array(LIMITS.beams);
  /** Where the ship is by the time it does what is being decided right now. */
  private fromX = 0;
  private fromZ = 0;
  private readonly lag: number;
  /** Fingers on keys only know full speed and stop. The better the pilot, the shorter the taps. */
  private readonly tap: number;
  /** Steps between two decisions. */
  protected pace: number;

  /**
   * `skill` from 0 to 1 changes how often it thinks and how far it keeps away from danger. `reaction` is the time in
   * seconds between seeing something and doing something about it. Nobody is late with the own ship: only the plan
   * is late, the hands always know where the ship is. And the better the pilot, the more of the delay is made up for
   * by thinking ahead.
   */
  constructor(
    private readonly skill = 1,
    private readonly reaction = 0,
  ) {
    this.lag = reaction * skill;
    this.pace = Math.round(4 + (1 - skill) * 14);
    this.tap = reaction > 0 ? (1 - skill) * 1.3 : 0;
  }

  think(w: World): PlayerInput {
    const { input, orders } = this;
    input.dash = false;
    input.nova = false;
    input.overdrive = false;
    this.now++;
    if (this.cooldown-- <= 0) {
      this.cooldown = this.pace;
      orders.push(this.decide(w));
    }
    while (orders.length > 0 && orders[0]!.at <= this.now) {
      this.order = orders.shift()!;
      input.dash ||= this.order.dash;
      input.nova ||= this.order.nova;
      input.overdrive ||= this.order.overdrive;
    }
    this.steer(w);
    return input;
  }

  private steer(w: World): void {
    const { input, order } = this;
    const p = w.player;
    // The ship glides on for a moment, and whoever flies it knows that.
    const glide = 0.8 / p.stats.accel;
    const dx = order.x - p.x - p.vx * glide;
    const dz = order.z - p.z - p.vz * glide;
    const len = Math.hypot(dx, dz);
    let push = 0;
    if (this.reaction > 0) push = len > this.tap ? 1 / len : 0;
    else if (len > 0.1) push = Math.min(1, len / 1.4) / len;
    input.moveX = dx * push;
    input.moveZ = dz * push;
    input.target = null;
    input.fire = order.fire;
  }

  private decide(w: World): Order {
    const p = w.player;
    const order: Order = {
      at: this.now + Math.round(this.reaction / STEP),
      x: 0,
      z: 0,
      fire: w.phase === 'fight',
      dash: false,
      nova: false,
      overdrive: false,
    };
    if (w.offer) {
      order.x = GATE_X[this.chooseGate(w, w.offer.cards)]!;
      order.z = w.offer.z;
      return order;
    }
    const goal = this.chooseGoal(w);
    // The ship goes on with the last order until this one arrives.
    const way = Math.hypot(this.order.x - p.x, this.order.z - p.z);
    const done = way > 0.01 ? Math.min(1, (p.stats.speed * this.lag) / way) : 0;
    this.fromX = p.x + (this.order.x - p.x) * done;
    this.fromZ = p.z + (this.order.z - p.z) * done;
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
    consider(this.fromX, this.fromZ);
    consider(goal.x, goal.z);
    for (const [reach, directions] of REACH) {
      for (let i = 0; i < directions; i++) {
        const a = (i / directions) * Math.PI * 2;
        consider(this.fromX + Math.cos(a) * reach, this.fromZ + Math.sin(a) * reach);
      }
    }

    // The hands of a person never hit the place exactly.
    const miss = this.reaction > 0 ? (1 - this.skill) * 0.9 : 0;
    order.x = this.bestX + Math.sin(this.now * 0.017) * miss;
    order.z = this.bestZ + Math.sin(this.now * 0.011 + 2) * miss;
    order.dash = danger > 0.9 && p.dashCd <= 0 && this.skill > 0.4;
    this.passVeil(w, order);
    order.nova = p.nova > 0 && (danger > 2.2 || (danger > 0.9 && p.hull < p.stats.hull * 0.45));
    order.overdrive = p.overdrive >= 1 && (w.enemies.count > 3 || w.boss !== null);
    return order;
  }

  /** No way around it: wait for the wall with the dash ready, and go straight through. */
  private passVeil(w: World, order: Order): void {
    const p = w.player;
    let z = -Infinity;
    let vz = 0;
    w.hostile.forEach((s) => {
      if (s.by !== 'veil' || s.z > p.z || s.z < z) return;
      z = s.z;
      vz = s.vz;
    });
    if (z === -Infinity) return;
    // Where it will be when the fingers have done what is decided now.
    const gap = p.z - (z + vz * w.hostileScale * this.reaction);
    if (gap < DASH_REACH) {
      order.dash = true;
      order.x = p.x;
      order.z = p.z - 14;
    } else if (gap < DASH_REACH * 3) order.dash = false;
  }

  /** A good pilot has a plan, everybody else takes what looks nice. */
  private chooseGate(w: World, cards: readonly Card[]): number {
    if (this.skill < 0.6) return (w.config.seed * 7 + w.taken.length * 5) % cards.length;
    const worth = (c: Card): number => {
      if (c.kind === 'fusion') return 99;
      if (c.kind === 'gift') return c.id === 'life' ? 5 : 1;
      const place = FAVOURITES.indexOf(c.id);
      return (place < 0 ? 4 : 20 - place) + rankOf(w.player, c.id) * 3 + c.ranks * 4;
    };
    const list = cards.map(worth);
    return list.indexOf(Math.max(...list));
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

  /** On which side of the beams the way begins. Zero means that there is nothing to cross. */
  private lookAtSides(w: World): void {
    const { beams } = w;
    const ahead = this.lag * 120;
    for (let i = 0; i < beams.count; i++) {
      const b = beams.items[i]!;
      this.sides[i] = 0;
      if (b.warm - b.age > this.lag + 0.35) continue;
      const heading = b.heading + (b.heading - b.pheading) * ahead;
      const x = this.fromX - b.x - (b.x - b.px) * ahead;
      const z = this.fromZ - b.z - (b.z - b.pz) * ahead;
      const along = -Math.sin(heading) * x - Math.cos(heading) * z;
      if (along >= 0 && along <= b.len) this.sides[i] = Math.sin(heading) * z - Math.cos(heading) * x;
    }
  }

  private dangerOnTheWay(w: World, tx: number, tz: number): number {
    const p = w.player;
    const speed = p.stats.speed;
    const margin = 0.35 + this.skill * 0.75;
    const dx = tx - this.fromX;
    const dz = tz - this.fromZ;
    const dist = Math.hypot(dx, dz) || 1;
    let total = 0;
    this.lookAtSides(w);

    for (const look of LOOK_AHEAD) {
      const k = Math.min(1, (speed * look) / dist);
      const x = this.fromX + dx * k;
      const z = this.fromZ + dz * k;
      const t = look + this.lag;
      const ht = t * w.hostileScale;
      const near = (ox: number, oz: number, r: number): void => {
        const ex = ox - x;
        const ez = oz - z;
        if (ex > r || ex < -r || ez > r || ez < -r) return;
        const d = Math.sqrt(ex * ex + ez * ez);
        if (d < r) total += (1 - d / r) * (1.25 - look);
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
        for (const part of boss.parts) {
          if (part.state === 'dead' || part.state === 'hidden' || Math.abs(part.y) > 4) continue;
          const vx = (part.x - part.px) * 120;
          const vz = (part.z - part.pz) * 120;
          near(part.x + vx * t, part.z + vz * t, part.r + p.stats.bodyR + 1.4);
        }
      for (let i = 0; i < beams.count; i++) {
        const b = beams.items[i]!;
        const until = b.warm - b.age;
        if (until > t + 0.35) {
          this.sides[i] = 0;
          continue;
        }
        // Where the beam will be by then, as long as it keeps turning like this.
        const ahead = t * 120;
        const heading = b.heading + (b.heading - b.pheading) * ahead;
        const ox = b.x + (b.x - b.px) * ahead;
        const oz = b.z + (b.z - b.pz) * ahead;
        const bx = -Math.sin(heading);
        const bz = -Math.cos(heading);
        const along = (x - ox) * bx + (z - oz) * bz;
        if (along < 0 || along > b.len) {
          this.sides[i] = 0;
          continue;
        }
        const side = (x - ox) * bz - (z - oz) * bx;
        const off = Math.abs(side);
        const core = b.width * 0.5 + p.stats.hitR;
        // Whoever cannot stop at the exact place stays further away.
        const reach = core + 0.9 + this.tap;
        // Nobody knows for sure where it will be, so what is near counts more than what is far.
        const weight = 1.15 - look * 1.45;
        if (off < core) total += 2 * weight;
        else if (off < reach) total += (0.08 + (1 - (off - core) / (reach - core)) * 0.9) * weight;
        else if (off < reach + ROOM) total += (1 - (off - reach) / ROOM) * 0.08 * weight;
        // On the other side already? Then the way went through the beam between two looks.
        if (until < t && this.sides[i]! * side < 0) total += 5 * weight;
        this.sides[i] = side;
      }
    }
    // Corners are traps.
    if (Math.abs(tx) > ARENA.halfW - 2) total += 0.05;
    return total;
  }
}
