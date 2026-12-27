import type { Script } from '@/core/script';
import { TAU } from '@/core/math';
import type { BossPart, HostileShot } from './types';
import type { World } from './world';

/** Building blocks for attacks. Bosses combine these into their own patterns. */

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
  const { kind = 'orb', dmg = 15, r = 0.42, gap = 0, gapAt = 0 } = style;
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
  const { kind = 'orb', dmg = 15, r = 0.42 } = style;
  for (let i = 0; i < count; i++) {
    const k = count === 1 ? 0 : i / (count - 1) - 0.5;
    w.shootHostile(kind, x, z, heading + k * spread, speed, dmg, r);
  }
  flash(w, kind, x, z, 1.2);
};

export const single = (w: World, x: number, z: number, heading: number, speed: number, style: ShotStyle = {}): void => {
  const { kind = 'orb', dmg = 15, r = 0.42 } = style;
  w.shootHostile(kind, x, z, heading, speed, dmg, r);
  flash(w, kind, x, z, 0.8);
};

/** Makes a part glow for `time` seconds as a warning. */
export function* chargeUp(parts: BossPart[], time: number): Script {
  const steps = Math.max(1, Math.round(time * 30));
  for (let i = 1; i <= steps; i++) {
    for (const p of parts) if (p.state !== 'dead') p.charge = i / steps;
    yield time / steps;
  }
  for (const p of parts) p.charge = 0;
}
