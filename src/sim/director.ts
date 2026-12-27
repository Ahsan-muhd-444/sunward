import type { Script } from '@/core/script';
import { ENEMIES } from '@/content/enemies';
import type { PathId } from '@/content/paths';
import { startBoss } from './boss';
import type { BossId, Enemy, EnemyId, RockSize } from './types';
import type { World } from './world';

export interface SquadOptions {
  mirror?: boolean;
  /** Seconds between two ships of the group. */
  gap?: number;
  speed?: number;
  elite?: boolean;
  /** Every n-th ship also shoots. 0 means none. */
  shooters?: number;
  /** Shifts the whole group. */
  x?: number;
  z?: number;
  /** Moves every ship sideways compared to the one before. */
  stagger?: number;
}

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

const WARNING_TIME = 2.6;
/** Where the mines of a string wait before they rise. */
const DEEP = -15;

/**
 * The words used to write sectors. Sector scripts read like a list of events:
 *
 *   yield* d.squad('mite', 'swoop', 6);
 *   yield d.cleared(8);
 *   yield* d.boss('harrow');
 */
export class Director {
  constructor(readonly w: World) {}

  /** Runs a script next to the current one. */
  also(script: Script): void {
    this.w.script.start(script, 'side');
  }

  radio(line: string): void {
    this.w.emit({ t: 'radio', line });
  }

  wave(index: number, total: number): void {
    this.w.waveIndex = index;
    this.w.waveTotal = total;
    this.w.emit({ t: 'wave', index, total });
  }

  /** Waits until all enemies are gone, or until `limit` seconds have passed. */
  cleared(limit = 20): () => boolean {
    const { w } = this;
    let left = limit;
    let last = w.time;
    return () => {
      left -= (w.time - last) * w.hostileScale;
      last = w.time;
      if (left <= 0) return true;
      const { enemies } = w;
      for (let i = 0; i < enemies.count; i++) if (enemies.items[i]!.kind !== 'mine') return false;
      return true;
    };
  }

  /** A group that flies along one of the prepared paths, one ship after the other. */
  *squad(kind: EnemyId, path: PathId, count: number, o: SquadOptions = {}): Script {
    const { gap = 0.24, shooters = 0 } = o;
    for (let i = 0; i < count; i++) {
      this.w.spawnOnPath(kind, path, {
        mirror: o.mirror ?? false,
        speed: o.speed ?? 23,
        elite: o.elite ?? false,
        offX: (o.x ?? 0) + (o.stagger ?? 0) * (i - (count - 1) / 2),
        offZ: o.z ?? 0,
        shooter: shooters > 0 && i % shooters === 0,
      });
      yield gap;
    }
  }

  /** The same group from both sides at once. */
  *pincer(kind: EnemyId, path: PathId, count: number, o: SquadOptions = {}): Script {
    const { gap = 0.24 } = o;
    for (let i = 0; i < count; i++) {
      for (const mirror of [false, true]) {
        this.w.spawnOnPath(kind, path, {
          mirror,
          speed: o.speed ?? 23,
          elite: o.elite ?? false,
          offX: o.x ?? 0,
          offZ: o.z ?? 0,
          shooter: (o.shooters ?? 0) > 0 && i % o.shooters! === 0,
        });
      }
      yield gap;
    }
  }

  /** Ships that fly to fixed spots and fight from there. */
  *station(
    kind: EnemyId,
    spots: readonly (readonly [x: number, z: number])[],
    o: { gap?: number; elite?: boolean } = {},
  ): Script {
    const { rng } = this.w;
    for (const [x, z] of spots) {
      const spec: Partial<Enemy> = {
        elite: o.elite ?? false,
        hx: x,
        hz: z,
        // They come from far away, some from above and some from below.
        y: rng.sign() * rng.range(9, 20),
      };
      this.w.spawnEnemy(kind, x * 1.6 + rng.range(-6, 6), -78, spec);
      yield o.gap ?? 0.3;
    }
  }

  /** Spinning blades that swing their way down the screen. */
  *weavers(count: number, o: { gap?: number; elite?: boolean; swing?: number } = {}): Script {
    for (let i = 0; i < count; i++) {
      const x = count === 1 ? 0 : -11 + (22 * i) / (count - 1);
      this.w.spawnEnemy('weaver', x, -72, {
        hx: x,
        a: i * 1.7,
        b: o.swing ?? 7,
        y: -12,
        fireT: 1.4 + i * 0.3,
        elite: o.elite ?? false,
      });
      yield o.gap ?? 0.7;
    }
  }

  *sowers(count: number, o: { gap?: number; elite?: boolean } = {}): Script {
    for (let i = 0; i < count; i++) {
      const mirror = i % 2 === 0 ? 1 : -1;
      const z = -34 - (i % 3) * 5;
      this.w.spawnEnemy('sower', -29 * mirror, z, {
        hz: z,
        mirror,
        y: 7,
        fireT: 0.9,
        elite: o.elite ?? false,
      });
      yield o.gap ?? 1.6;
    }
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
      const x = w.rng.range(-23, 23);
      const v = w.rng.range(slow, fast) * (1.15 - size * 0.12);
      const drift = o.drift ?? 2.5;
      // Rocks on the outside drift inwards, so they always matter.
      w.spawnRock(size, x, -68, w.rng.range(-drift, drift) - x * 0.06, v);
      yield gap * w.rng.range(0.6, 1.4);
    }
  }

  /** A wall of rocks from side to side. It has one gap, `width` wide, and it can be shot to pieces. */
  *wall(gap: number, o: { width?: number; speed?: number; slant?: number; rich?: boolean } = {}): Script {
    const { w } = this;
    const { width = 9, speed = 12, slant = 0 } = o;
    for (let x = -24.2; x < 25; x += 4.4) {
      if (Math.abs(x - gap) < width / 2 + 2) continue;
      w.spawnRock(
        w.rng.chance(0.62) ? 2 : 1,
        x + w.rng.range(-0.5, 0.5),
        -70 - Math.abs(slant) * 24 + slant * x - w.rng.range(0, 2),
        0,
        speed,
      );
    }
    // Something worth picking up shows where the gap is.
    if (o.rich) w.spawnRock(1, gap, -72 - Math.abs(slant) * 24 + slant * gap, 0, speed, true);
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
    const warm = (o.warm ?? 1.25) / Math.sqrt(w.difficulty.fireRate);
    for (const [i, line] of lines.entries()) {
      const left = i % 2 === 0;
      w.spawnBeam({
        x: o.rows ? (left ? -48 : 48) : line,
        z: o.rows ? line : -90,
        heading: o.rows ? (left ? -Math.PI / 2 : Math.PI / 2) : Math.PI,
        width: o.width ?? 1.1,
        warm,
        live: 0.4,
      });
      yield o.gap ?? 0.06;
    }
  }

  /** One large rock full of crystals. Always drops a pickup. */
  richRock(size: RockSize = 2, x = this.w.rng.range(-12, 12)): void {
    this.w.spawnRock(size, x, -68, 0, 9, true);
  }

  /** Warning, entrance and fight. Ends when the boss is gone. */
  *boss(id: BossId): Script {
    const { w } = this;
    w.script.stop('side');
    w.emit({ t: 'bossWarning', boss: id });
    yield WARNING_TIME;
    startBoss(w, id);
    yield () => w.boss === null;
    yield 1.2;
  }

  /** Total strength of the enemies on screen, used by endless mode. */
  threat(): number {
    let sum = 0;
    const { enemies } = this.w;
    for (let i = 0; i < enemies.count; i++) {
      const e = enemies.items[i]!;
      sum += ENEMIES[e.kind].threat * (e.elite ? 2 : 1);
    }
    return sum;
  }
}
