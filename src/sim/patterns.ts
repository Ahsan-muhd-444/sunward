import { FIRE } from '@/content/enemies';
import type { Script } from '@/core/script';
import { clamp, TAU } from '@/core/math';
import type { BossPart, HostileShot } from './types';
import type { World } from './world';

/** Building blocks for attacks. Bosses combine these into their own patterns. */

/** A pause or a warning between two attacks. The mode decides how long it is, and later bosses take less time. */
export const rest = (w: World, seconds: number): number => w.warn(seconds);

/** A glow has to last at least so long, or nobody sees it in time. */
const SHORTEST_GLOW = 0.4;

/**
 * Plays the attacks of a phase in a new order every round, and never the same one twice in a row.
 * When `running` says no, the attack ends at once, in the middle of a pause as well. Whatever it has to put back
 * belongs in a `finally`.
 */
export function* deck(w: World, running: () => boolean, attacks: readonly (() => Script)[]): Script {
  const cards = attacks.slice();
  const now = (): number => w.boss?.age ?? w.time;
  let last: (() => Script) | null = null;
  while (running()) {
    for (let i = cards.length - 1; i > 0; i--) {
      const j = w.rng.int(0, i);
      [cards[i], cards[j]] = [cards[j]!, cards[i]!];
    }
    if (cards[0] === last && cards.length > 1) cards.push(cards.shift()!);
    for (const attack of cards) {
      if (!running()) return;
      last = attack;
      const script = attack();
      // The boss has its own clock, because some powers slow it down.
      let due = now();
      for (let step = script.next(); !step.done; step = script.next()) {
        const wait = step.value;
        if (typeof wait === 'number') {
          due += wait;
          yield () => now() >= due - 1e-9 || !running();
        } else {
          yield () => wait() || !running();
          due = now();
        }
        if (running()) continue;
        script.return();
        return;
      }
    }
  }
}

export interface ShotStyle {
  kind?: HostileShot;
  dmg?: number;
  r?: number;
}

const flash = (w: World, kind: HostileShot, x: number, z: number, size: number): void =>
  w.emit({ t: 'enemyFire', kind, x, z, size });

/** Shots in every direction. `gap` leaves an opening of that many radians around `gapAt`. */
export const ring = (
  w: World,
  x: number,
  z: number,
  count: number,
  speed: number,
  start = 0,
  style: ShotStyle & { gap?: number; gapAt?: number } = {},
): void => {
  const { kind = 'orb', dmg = FIRE.shot, r = 0.42, gap = 0, gapAt = 0 } = style;
  for (let i = 0; i < count; i++) {
    const h = start + (i / count) * TAU;
    if (gap > 0) {
      const off = Math.abs(((h - gapAt + Math.PI * 5) % TAU) - Math.PI);
      if (off < gap / 2) continue;
    }
    w.shootHostile(kind, x, z, h, speed, dmg, r);
  }
  flash(w, kind, x, z, 1.8);
};

/** Shots side by side around one direction. `spread` is the total angle. */
export const fan = (
  w: World,
  x: number,
  z: number,
  heading: number,
  count: number,
  spread: number,
  speed: number,
  style: ShotStyle = {},
): void => {
  const { kind = 'orb', dmg = FIRE.shot, r = 0.42 } = style;
  for (let i = 0; i < count; i++) {
    const k = count === 1 ? 0 : i / (count - 1) - 0.5;
    w.shootHostile(kind, x, z, heading + k * spread, speed, dmg, r);
  }
  flash(w, kind, x, z, 1.2);
};

/** A row of shots from edge to edge. The only way through is a hole of `room` around `hole`. */
export const row = (w: World, z: number, hole: number, room: number, speed: number, style: ShotStyle = {}): void => {
  const { kind = 'orb', dmg = FIRE.light, r = 0.42 } = style;
  for (let x = -21; x <= 21; x += 1.5) {
    if (Math.abs(x - hole) < room / 2) continue;
    w.shootHostile(kind, x, z, Math.PI, speed, dmg, r);
  }
  flash(w, kind, 0, z, 1.6);
};

/** Places for the holes of several rows. Each one is somewhere else, but never too far from the one before. */
export const holes = (w: World, count: number, step = 7): number[] => {
  const list: number[] = [];
  let x = clamp(w.player.x + w.rng.sign() * w.rng.range(3, 6), -14, 14);
  for (let i = 0; i < count; i++) {
    list.push(x);
    const side = x > 14 - step ? -1 : x < step - 14 ? 1 : w.rng.sign();
    x = clamp(x + side * w.rng.range(step * 0.6, step), -14, 14);
  }
  return list;
};

export const single = (w: World, x: number, z: number, heading: number, speed: number, style: ShotStyle = {}): void => {
  const { kind = 'orb', dmg = FIRE.shot, r = 0.42 } = style;
  w.shootHostile(kind, x, z, heading, speed, dmg, r);
  flash(w, kind, x, z, 0.8);
};

/** The height on the screen where the ship usually is. Beams that turn are measured there. */
const SHIP_Z = 2;

/** Heading from a gun to a place in front of the ship. */
export const towards = (from: { x: number; z: number }, x: number): number => Math.atan2(from.x - x, from.z - SHIP_Z);

/** The side with more room, seen from the ship. Whatever chases the ship should chase it that way. */
export const roomySide = (w: World): 1 | -1 => (Math.abs(w.player.x) < 1.5 ? w.rng.sign() : w.player.x > 0 ? -1 : 1);

/** Makes a part glow for `time` seconds as a warning. */
export function* chargeUp(parts: BossPart[], seconds: number): Script {
  const time = Math.max(SHORTEST_GLOW, seconds);
  const steps = Math.max(1, Math.round(time * 30));
  try {
    for (let i = 1; i <= steps; i++) {
      for (const p of parts) if (p.state !== 'dead') p.charge = i / steps;
      yield time / steps;
    }
  } finally {
    for (const p of parts) p.charge = 0;
  }
}
