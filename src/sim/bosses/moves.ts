import { FIRE } from '@/content/enemies';
import { angleDelta, clamp, TAU } from '@/core/math';
import type { Script } from '@/core/script';
import { chargeUp, fan, holes, rest, ring, roomySide, single, towards, type ShotStyle } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';

/** Attacks that more than one boss knows. */

interface Place {
  x: number;
  z: number;
}

/** Where something is, seen from the middle of a boss. 0 is straight down, right is positive. */
export const angleTo = (b: Place, x: number, z: number): number => Math.atan2(x - b.x, z - b.z);

/**
 * How far `count` rays may turn to one side, in radians. The ray behind the ship pushes it along, and it always has to
 * leave a little room at the wall. Only true as long as the boss stands still.
 */
export const swingRoom = (w: World, b: Place, dir: 1 | -1, count: number): number =>
  Math.abs(angleTo(b, dir * 14, 2) - angleTo(b, w.player.x, w.player.z) + (dir * Math.PI) / count);

/** Beams from the middle of a boss start this far outside of it. */
const RIM = 3.4;

/** The light has found the ship and stands still. This is the time to get out of it. */
const LOCK = 0.42;
const LIGHT_LIVE = 0.45;

/**
 * A light that looks for the ship, stops, and burns where it looks. `speed` is how fast it moves where the ship is.
 * That is slower than every ship, so whoever keeps flying gets away and whoever turns back does not.
 */
export function* hunt(
  w: World,
  b: Boss,
  o: { from: number; speed?: number; width?: number; look?: (heading: number) => void },
): Script {
  const { from, speed = 15, width = 3.2, look } = o;
  const seek = rest(w, 1.2);
  let last = 0;
  w.spawnBeam({
    x: b.x - Math.sin(from) * RIM,
    z: b.z - Math.cos(from) * RIM,
    heading: from,
    width,
    warm: seek + LOCK,
    live: LIGHT_LIVE,
    follow: (beam) => {
      if (b.state !== 'fight') return false;
      const dt = beam.age - last;
      last = beam.age;
      if (beam.age < seek) {
        const far = Math.max(8, Math.hypot(w.player.x - b.x, w.player.z - b.z));
        const turn = (speed * dt) / far;
        beam.heading += clamp(angleDelta(beam.heading, w.aim(b.x, b.z)), -turn, turn);
        beam.x = b.x - Math.sin(beam.heading) * RIM;
        beam.z = b.z - Math.cos(beam.heading) * RIM;
      }
      look?.(beam.heading);
      return true;
    },
  });
  yield seek + LOCK + LIGHT_LIVE;
}

/** An arm that can leave its place. `out` sends it to the place that `aim` has set, and it comes back on its own. */
export interface Arm {
  part: BossPart;
  aim: (x: number, z: number) => void;
  out: (on: boolean) => void;
  reach: () => number;
}

/** A marked lane first, then the arm itself. Where it hits the ground, splinters fly in all directions. */
export function* strike(w: World, b: Boss, arm: Arm, o: { splinters?: number; lead?: number } = {}): Script {
  const { part: p } = arm;
  const { splinters = 12, lead = 0 } = o;
  const x = clamp(w.player.x + w.player.vx * lead, -17, 17);
  const z = clamp(w.player.z + 1, -14, 6);
  const warm = rest(w, 1.05);
  const able = (): boolean => b.state === 'fight' && p.state === 'open';
  yield () => !able() || arm.reach() < 0.03;
  if (!able()) return;
  arm.aim(x, z);
  w.spawnBeam({
    x: p.x,
    z: p.z,
    heading: Math.atan2(p.x - x, p.z - z),
    len: Math.hypot(x - p.x, z - p.z) + p.r,
    width: p.r * 1.7,
    warm,
    // Only a line. What hurts is the arm.
    live: 0,
    follow: (line) => {
      if (!able() || line.age > warm - 0.02) return false;
      p.charge = line.age / warm;
      line.x = p.x;
      line.z = p.z;
      line.heading = Math.atan2(p.x - x, p.z - z);
      line.len = Math.hypot(x - p.x, z - p.z) + p.r;
      return true;
    },
  });
  try {
    yield warm;
    if (!able()) return;
    arm.out(true);
    w.emit({ t: 'dartRush', x: p.x, z: p.z });
    yield () => !able() || arm.reach() >= 1;
    if (!able()) return;
    if (splinters > 0) ring(w, p.x, p.z, splinters, 11, w.rng.next(), { kind: 'shard', dmg: FIRE.light, r: 0.38 });
    yield 0.26;
  } finally {
    arm.out(false);
    p.charge = 0;
  }
}

/** Curtains from one point, each with one hole. The hole wanders, and the ship has to go with it. */
export function* waves(
  w: World,
  from: Place,
  count: number,
  o: { step?: number; room?: number; speed?: number; pause?: number; wander?: number } = {},
): Script {
  const { step = 0.07, room = 6, speed = 12, pause = 0.7, wander = 7 } = o;
  for (const [i, x] of holes(w, count, wander).entries()) {
    const at = towards(from, x);
    const half = room / 2 / Math.hypot(from.x - x, from.z);
    for (let h = Math.PI - 1.2 + ((i % 2) * step) / 2; h < Math.PI + 1.2; h += step)
      if (Math.abs(angleDelta(h, at)) > half) w.shootHostile('orb', from.x, from.z, h, speed, FIRE.light);
    // The hole is a way through and no place to stay.
    if (i % 2 === 1) w.shootHostile('heavy', from.x, from.z, w.aim(from.x, from.z), speed + 4, FIRE.heavy, 0.7);
    w.emit({ t: 'enemyFire', kind: 'orb', x: from.x, z: from.z, size: 1.8 });
    yield rest(w, pause);
  }
}

/**
 * Short bursts straight at the ship, next to an attack that fills the whole screen. Without them every pattern has a
 * quiet corner. `gun` names the part that fires next, so a boss that has lost some of them fires less often.
 */
export function* snipe(
  w: World,
  b: Boss,
  gun: (i: number) => BossPart | undefined,
  o: ShotStyle & { time: number; pause?: number; shots?: number; speed?: number },
): Script {
  const { time, pause = 0.85, shots = 2, speed = 18, ...style } = o;
  const step = Math.max(0.3, rest(w, pause));
  for (let i = 0; i < Math.floor(time / step); i++) {
    const from = gun(i);
    if (b.state !== 'fight') return;
    if (from && from.state !== 'dead' && from.state !== 'hidden') {
      // Every other burst goes to the place where the ship will be.
      const heading = w.aim(from.x, from.z, i % 2 === 0 ? 0 : 0.28);
      for (let k = 0; k < shots; k++) {
        single(w, from.x, from.z, heading, speed, style);
        yield 0.09;
      }
    }
    yield step - shots * 0.09;
  }
}

/** Arms of shots that turn. `turn` says how far with every step, in radians. */
export function* spiral(
  w: World,
  from: BossPart,
  o: { arms: number; time: number; turn: (i: number) => number; speed?: number; gap?: number },
): Script {
  const { arms, time, turn, speed = 11, gap = 0.08 } = o;
  yield* chargeUp([from], rest(w, 0.5));
  const steps = Math.round(time / gap);
  let h = w.rng.range(0, TAU);
  try {
    for (let i = 0; i < steps; i++) {
      from.charge = 0.8;
      h += turn(i);
      for (let a = 0; a < arms; a++) w.shootHostile('orb', from.x, from.z, h + (a / arms) * TAU, speed, FIRE.light);
      if (i % 4 === 0) w.emit({ t: 'enemyFire', kind: 'orb', x: from.x, z: from.z, size: 1 });
      yield gap;
    }
  } finally {
    from.charge = 0;
  }
}

/** Shots that need the walls of glass: they fly to the sides first and come back across the whole arena. */
export function* bank(w: World, from: Place, rounds: number, shots = 5): Script {
  for (let i = 0; i < rounds; i++) {
    for (const side of [-1, 1])
      fan(w, from.x, from.z, Math.PI + side * w.rng.range(0.72, 1.02), shots, shots * 0.085, 15, { dmg: FIRE.light });
    if (i % 2 === 1) fan(w, from.x, from.z, w.aim(from.x, from.z), 3, 0.3, 17);
    yield rest(w, 0.6);
  }
}

/** Rays from the open middle. They swing out, slow down and come back the same way. */
export function* sunrise(w: World, b: Boss, core: BossPart, count: number, time: number): Script {
  const warm = rest(w, 1.25);
  const start = b.age;
  const from = w.aim(b.x, b.z) + Math.PI / count;
  const dir = roomySide(w);
  const swing = Math.min(Math.PI / count + 0.34, swingRoom(w, b, dir, count));
  b.vars.still = 1;
  for (let i = 0; i < count; i++) {
    w.spawnBeam({
      x: b.x,
      z: b.z,
      heading: from + (i / count) * TAU,
      width: 1.3,
      warm,
      live: time,
      follow: (beam) => {
        if (b.state !== 'fight') return false;
        const t = clamp((b.age - start - warm) / time, 0, 1);
        core.charge = 1;
        const h = from + (i / count) * TAU + dir * swing * Math.sin(t * Math.PI);
        beam.heading = h;
        beam.x = b.x - Math.sin(h) * RIM;
        beam.z = b.z - Math.cos(h) * RIM;
        return true;
      },
    });
  }
  try {
    yield warm + 0.2;
    for (let i = 0; i < Math.floor(time / 0.8); i++) {
      ring(w, b.x, b.z, 16, 10.5, w.rng.next(), { dmg: FIRE.light });
      yield 0.8;
    }
  } finally {
    b.vars.still = 0;
    core.charge = 0;
  }
}
