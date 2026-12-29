import { angleDelta, clamp, clamp01, lerp, smoothstep, TAU } from '@/core/math';
import type { Script, ScriptRunner } from '@/core/script';
import { ARENA } from './config';
import type { HazardId, Rock, RockSize } from './types';
import type { World } from './world';

export interface RockOptions {
  /** Weights for the sizes S, M, L, XL. */
  sizes?: [number, number, number, number];
  speed?: [number, number];
  /** How much rocks drift sideways. */
  drift?: number;
}

export interface FuseOptions {
  /** How far the string reaches to the sides, and how often it goes back and forth. */
  swing?: number;
  turns?: number;
  /** From the first to the last mine. */
  length?: number;
  speed?: number;
  mirror?: boolean;
  /** A second string, mirrored, that crosses the first one. */
  double?: boolean;
}

/** Where the mines of a string wait before they rise. */
const DEEP = -15;
/** Guns that are too far away to be seen. */
const FAR_GUN = -90;
/** So far from the middle the ship is next to one of the sides. */
const BESIDE = 9;
/** This much room stays free between the wall and the outermost thread. */
const THREAD_CORNER = 2.8;
/** The light turns around a point behind the top edge, this far to both sides. */
const LIGHT_Z = -80;
const LIGHT_TURN = 0.42;
/** A wall of light: from where it comes, and how close its pieces are to each other. */
const VEIL = { z: -62, side: 14, step: 1.5 };
/** Any faster, and the heaviest ship could not turn around at the wall. */
const QUICKEST_BOLT = 0.36;
/** The rays of the beat come from here, and turn this far to both sides. */
const PULSAR_Z = -86;
const PULSAR_TURN = 0.31;

/**
 * Everything on the stage that is not a ship: rocks, mines, beams from far away. Sectors use it through the
 * Director, and the bosses call in the hazards of their own sector.
 */
export class Hazards {
  constructor(
    readonly w: World,
    private readonly runner: ScriptRunner = w.script,
  ) {}

  /** Runs a script next to the current one. */
  also(script: Script): void {
    this.runner.start(script, 'side');
  }

  /** A rock that is more than just a rock. */
  private rock(by: HazardId, ...at: Parameters<World['spawnRock']>): Rock | null {
    const rock = this.w.spawnRock(...at);
    if (rock) rock.by = by;
    return rock;
  }

  /** Rocks for `time` seconds, `rate` per second on average. */
  *rocks(time: number, rate: number, o: RockOptions = {}): Script {
    const { w } = this;
    const [s, m, l, xl] = o.sizes ?? [4, 4, 2, 0];
    const [slow, fast] = o.speed ?? [10, 17];
    const table: { item: RockSize; weight: number }[] = [
      { item: 0, weight: s },
      { item: 1, weight: m },
      { item: 2, weight: l },
      { item: 3, weight: xl },
    ];
    const count = Math.round(time * rate * w.difficulty.rocks);
    const gap = time / Math.max(1, count);
    for (let i = 0; i < count; i++) {
      const size = w.rng.weighted(table);
      let x = w.rng.range(-23, 23);
      const v = w.rng.range(slow, fast) * (1.15 - size * 0.12);
      const drift = o.drift ?? 2.5;
      // Rocks on the outside drift inwards, so they always matter.
      let vx = w.rng.range(-drift, drift) - x * 0.06;
      // Every third one comes for the ship. Without them there would be quiet corners.
      if (i % 3 === 1) {
        const flight = (w.player.z + 68) / v;
        x = clamp(w.player.x - vx * flight, -23, 23);
        vx = (w.player.x + w.rng.range(-0.8, 0.8) - x) / flight;
      }
      w.spawnRock(size, x, -68, vx, v);
      yield gap * w.rng.range(0.6, 1.4);
    }
  }

  /** A wall of rocks from side to side. It has one gap, `width` wide, and it can be shot to pieces. */
  *wall(gap: number, o: { width?: number; speed?: number; slant?: number; rich?: boolean } = {}): Script {
    const { w } = this;
    const { width = 9, speed = 12, slant = 0 } = o;
    for (let x = -24.2; x < 25; x += 4.4) {
      if (Math.abs(x - gap) < width / 2 + 2) continue;
      this.rock(
        'wall',
        w.rng.chance(0.62) ? 2 : 1,
        x + w.rng.range(-0.5, 0.5),
        -70 - Math.abs(slant) * 24 + slant * x - w.rng.range(0, 2),
        0,
        speed,
      );
    }
    // Something worth picking up shows where the gap is.
    if (o.rich) this.rock('wall', 1, gap, -72 - Math.abs(slant) * 24 + slant * gap, 0, speed, true);
    yield 0;
  }

  /**
   * Mines on a string that winds from left to right. The whole string rises out of the deep and then
   * drifts towards you. When one mine goes off, the fire runs along to both ends.
   */
  *fuse(o: FuseOptions = {}): Script {
    const { w } = this;
    const { swing = 13, turns = 1.5, speed = 6.5, length = 38, mirror = false } = o;
    const side = mirror ? -1 : 1;
    const start = w.time;
    let lastX = Infinity;
    let lastD = Infinity;
    for (let d = 0; d <= length; d += 0.25) {
      const x = Math.sin((d / length) * turns * Math.PI * 2) * swing * side;
      // All neighbours are equally far apart, however the string bends.
      if (Math.hypot(x - lastX, d - lastD) < 2.75) continue;
      lastX = x;
      lastD = d;
      const z = -21 - d + (w.time - start) * speed;
      w.spawnEnemy('mine', x, z, { y: DEEP, vz: speed });
      if (d === 0) w.meet('fuse');
      if (o.double && Math.abs(x) > 1.6) w.spawnEnemy('mine', -x, z, { y: DEEP, vz: speed });
      yield 0.035;
    }
  }

  /** Waits until there are no mines left, or until `limit` seconds have passed. */
  burnt(limit = 10): () => boolean {
    const { w } = this;
    const end = w.time + limit;
    return () => {
      if (w.time >= end) return true;
      for (let i = 0; i < w.enemies.count; i++) if (w.enemies.items[i]!.kind === 'mine') return false;
      return true;
    };
  }

  /**
   * Beams from guns far away. `lines` are places from left to right, or from front to back with
   * `rows`. Thin red lines show where they will burn, so there is always a safe lane.
   */
  *barrage(lines: readonly number[], o: { rows?: boolean; warm?: number; gap?: number; width?: number } = {}): Script {
    const { w } = this;
    const warm = this.warning(o.warm ?? 1.25);
    for (const [i, line] of lines.entries()) {
      const left = i % 2 === 0;
      w.spawnBeam({
        x: o.rows ? (left ? -48 : 48) : line,
        z: o.rows ? line : FAR_GUN,
        heading: o.rows ? (left ? -Math.PI / 2 : Math.PI / 2) : Math.PI,
        width: o.width ?? 1.1,
        warm,
        live: 0.4,
        by: 'barrage',
      });
      if (i === 0) w.meet('barrage');
      yield o.gap ?? 0.06;
    }
  }

  private warning(seconds: number): number {
    return this.w.warn(seconds);
  }

  /**
   * Rocks that are too fast to see coming. A thin line shows where each one will pass, and it always goes
   * through the place where the ship is right now. With `sides` they come in from left and right, past a boss.
   */
  *comets(
    count: number,
    o: { gap?: number; size?: RockSize; speed?: number; spread?: number; sides?: boolean } = {},
  ): Script {
    const { w } = this;
    const { gap = 0.7, size = 2, spread = 16 } = o;
    const speed = w.pace(o.speed ?? 62);
    let side = w.rng.sign();
    for (let i = 0; i < count; i++) {
      side = -side as 1 | -1;
      const x = o.sides ? side * w.rng.range(30, 42) : clamp(w.player.x + w.rng.range(-spread, spread), -23, 23);
      const z = o.sides ? -52 : -72;
      const heading = w.aim(x, z);
      const warn = this.warning(1.3);
      // The line stays until the comet is half way down.
      const gone = warn + 38 / speed;
      w.spawnBeam({ x, z, heading, width: 1.6, warm: gone + 1, live: 0, follow: (b) => b.age < gone });
      w.meet('comet');
      const launch = (): void => {
        this.rock('comet', size, x, z, -Math.sin(heading) * speed, -Math.cos(heading) * speed);
        w.emit({ t: 'dartRush', x, z: -50 });
      };
      this.also(
        (function* (): Script {
          yield warn;
          launch();
        })(),
      );
      yield gap;
    }
  }

  /**
   * Rocks that cross from both sides, `rate` per second. They sink a little, so no place is safe for long. While the
   * ship is close to one side, all of them come from the other one, so nobody is hit by what cannot be seen yet.
   */
  *traffic(time: number, rate: number, o: { speed?: [number, number] } = {}): Script {
    const { w } = this;
    const [slow, fast] = o.speed ?? [14, 19];
    const count = Math.round(time * rate * w.difficulty.rocks);
    for (let i = 0; i < count; i++) {
      const { x } = w.player;
      const side = Math.abs(x) > BESIDE ? -Math.sign(x) : i % 2 === 0 ? 1 : -1;
      const v = w.rng.range(slow, fast);
      const sink = w.rng.range(3, 5);
      const size = w.rng.weighted<RockSize>([
        { item: 0, weight: 3 },
        { item: 1, weight: 5 },
        { item: 2, weight: 2 },
      ]);
      // Every height in the middle of the screen gets its share.
      const z = w.rng.range(-25, 9) - (sink * 44) / v;
      this.rock('traffic', size, side * 44, z, -side * v, sink);
      yield (time / count) * w.rng.range(0.6, 1.4);
    }
  }

  /** Beams that strike where the ship is, one after the other. They punish everybody who stops. */
  *bolts(count: number, o: { gap?: number; width?: number } = {}): Script {
    const { w } = this;
    for (let i = 0; i < count; i++) {
      w.spawnBeam({
        x: w.player.x,
        z: FAR_GUN,
        heading: Math.PI,
        width: o.width ?? 1.6,
        warm: this.warning(0.9),
        live: 0.26,
        by: 'bolt',
      });
      w.meet('bolt');
      yield Math.max(QUICKEST_BOLT, this.warning(o.gap ?? 0.42));
    }
  }

  /** Two beams come in from the sides and leave a lane between them. The lane wanders for `time` seconds. */
  *press(time: number, o: { lane?: number } = {}): Script {
    const { w } = this;
    const half = (o.lane ?? 9.5) / 2;
    const warm = this.warning(1.5);
    const closing = 1.9;
    const dir = w.rng.sign();
    for (const side of [-1, 1]) {
      w.spawnBeam({
        x: side * 21,
        z: FAR_GUN,
        heading: Math.PI,
        width: 1.3,
        warm,
        live: time,
        by: 'press',
        follow: (b) => {
          const t = Math.max(0, b.age - warm);
          const wander = Math.sin(Math.max(0, t - closing * 0.5) * 1.05) * 11 * dir;
          b.x = lerp(side * 21, wander + side * half, smoothstep(0, closing, t));
          return true;
        },
      });
    }
    w.meet('press');
    yield warm + time + 0.3;
  }

  /** One long beam turns across the whole arena. The only way out is a dash through it. */
  *sweep(o: { time?: number; mirror?: boolean; width?: number } = {}): Script {
    const { w } = this;
    const time = (o.time ?? 2.7) / w.heat.speed;
    const side = o.mirror ? -1 : 1;
    const warm = this.warning(1.3);
    w.spawnBeam({
      x: 0,
      z: LIGHT_Z,
      heading: Math.PI - side * LIGHT_TURN,
      width: o.width ?? 2.4,
      warm,
      live: time,
      by: 'sweep',
      follow: (b) => {
        b.heading = Math.PI + side * lerp(-LIGHT_TURN, LIGHT_TURN, clamp01((b.age - warm) / time));
        return true;
      },
    });
    w.meet('sweep');
    yield warm + time * 0.75;
  }

  /**
   * Threads of light from top to bottom. All of them sway, so whoever wants to live goes where the lane goes. The
   * outermost ones turn around early enough: nobody is pressed against the wall.
   */
  *threads(time: number, o: { count?: number; sway?: number; width?: number } = {}): Script {
    const { w } = this;
    const { count = 4, sway = 5.5, width = 0.8 } = o;
    const warm = this.warning(1.6);
    const rate = 1.4 * Math.sqrt(w.heat.speed);
    const start = w.rng.range(0, TAU);
    for (let i = 0; i < count; i++) {
      const room = ARENA.halfW - THREAD_CORNER - sway;
      const home = lerp(-room, room, i / (count - 1));
      const at = (age: number): number => home + sway * Math.sin(start + age * rate + i * 0.4);
      w.spawnBeam({
        x: at(0),
        z: FAR_GUN,
        heading: Math.PI,
        width,
        warm,
        live: time,
        by: 'thread',
        follow: (b) => {
          b.x = at(b.age);
          return true;
        },
      });
    }
    w.meet('thread');
    yield warm + time + 0.3;
  }

  /**
   * Rays from one point behind the top edge, as regular as a clock. One of them always goes through the ship, and the
   * next ones show up when the last ones burn. With `rush` the beat gets faster until only that part of it is left.
   */
  *beat(beats: number, o: { step?: number; width?: number; rush?: number } = {}): Script {
    const { w } = this;
    const { step = 0.1, width = 1.3, rush = 1 } = o;
    for (let k = 0; k < beats; k++) {
      const warm = this.warning(1.15) * lerp(1, rush, beats > 1 ? k / (beats - 1) : 0);
      const first = angleDelta(Math.PI, w.aim(0, PULSAR_Z));
      const from = Math.ceil((-PULSAR_TURN - first) / step);
      const to = Math.floor((PULSAR_TURN - first) / step);
      for (let i = from; i <= to; i++)
        w.spawnBeam({ x: 0, z: PULSAR_Z, heading: Math.PI + first + i * step, width, warm, live: 0.3, by: 'beat' });
      w.meet('beat');
      yield warm;
    }
    yield 0.4;
  }

  /** Two walls of glass, left and right of the arena. For `time` seconds every shot comes back from them once. */
  mirrors(time: number): void {
    Object.assign(this.w.glass, { left: time, life: time });
    this.w.emit({ t: 'glassUp' });
    this.w.meet('mirror');
  }

  /** The pull of the hole: a current that turns around every `period` seconds. `pull` also drags the ship upwards. */
  *tide(time: number, o: { strength?: number; period?: number; pull?: number } = {}): Script {
    const { strength = 7, period = 2.6, pull = 0 } = o;
    let side = this.w.rng.sign();
    this.w.meet('stream');
    for (let t = 0; t < time - 0.01; t += period) {
      this.stream(period, side * strength, -pull);
      side = side > 0 ? -1 : 1;
      yield period;
    }
  }

  /** A current that carries the ship along for `time` seconds, `x` and `z` units per second. */
  stream(time: number, x: number, z = 0): void {
    Object.assign(this.w.stream, { left: time, toX: x, toZ: z });
  }

  /** Rocks that fall the wrong way: from behind the ship to the top. A line shows where, long enough before. */
  *fallers(count: number, o: { gap?: number; size?: RockSize; speed?: number; spread?: number } = {}): Script {
    const { w } = this;
    const { gap = 0.6, size = 1, spread = 11 } = o;
    const speed = w.pace(o.speed ?? 20);
    for (let i = 0; i < count; i++) {
      const x = clamp(w.player.x + w.rng.range(-spread, spread), -20, 20);
      const warn = this.warning(1.3);
      const gone = warn + 26 / speed;
      w.spawnBeam({ x, z: ARENA.cullZ, heading: 0, width: 1.4, warm: gone + 1, live: 0, follow: (b) => b.age < gone });
      w.meet('faller');
      const launch = (): Rock | null => this.rock('faller', size, x, ARENA.cullZ, 0, -speed);
      this.also(
        (function* (): Script {
          yield warn;
          launch();
        })(),
      );
      yield gap;
    }
  }

  /**
   * A wall of light from edge to edge, without a gap. Whoever has a dash or a Nova left gets through, and nobody
   * else, so it is slow and can be seen from far away.
   */
  *veil(count = 1, o: { gap?: number; speed?: number; z?: number } = {}): Script {
    const { w } = this;
    const { speed = 15 } = o;
    for (let i = 0; i < count; i++) {
      for (let k = -VEIL.side; k <= VEIL.side; k++) {
        const s = w.shootHostile('veil', k * VEIL.step, o.z ?? VEIL.z, Math.PI, speed);
        if (s) s.by = 'veil';
      }
      w.meet('veil');
      yield o.gap ?? 2.4;
    }
  }

  /** One large rock full of crystals. Always drops a pickup. */
  richRock(size: RockSize = 2, x = this.w.rng.range(-12, 12)): void {
    this.w.spawnRock(size, x, -68, 0, 9, true);
  }
}
