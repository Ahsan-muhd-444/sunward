import type { Script } from '@/core/script';
import { ENEMIES } from '@/content/enemies';
import type { PathId } from '@/content/paths';
import { startBoss } from './boss';
import { openGates } from './gates';
import { Hazards } from './hazards';
import { BOSS_INTRO_TIME, RETRY_BOSS_TIME } from './config';
import type { BossId, Enemy, EnemyId, LessonId, ThreatId } from './types';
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

const WARNING_TIME = 2.6;
/** After this many seconds a lesson goes on by itself. Nobody has to press a key to get rid of it. */
const PATIENCE = 20;
/** So long everybody can see that it worked. */
const PRAISE = 0.8;

/**
 * The words used to write sectors. Sector scripts read like a list of events:
 *
 *   yield* d.squad('mite', 'swoop', 6);
 *   yield d.cleared(8);
 *   yield* d.boss('harrow');
 */
export class Director extends Hazards {
  radio(line: string): void {
    // In a new try Wren speaks first, see run.ts, and nobody says hello twice.
    if (this.w.greeted && line.endsWith('.start')) return;
    this.w.emit({ t: 'radio', line });
  }

  wave(index: number, total: number): void {
    this.w.waveIndex = index;
    this.w.waveTotal = total;
    this.w.emit({ t: 'wave', index, total });
  }

  /**
   * Explains one thing and waits until the player has done it. The enemy side stands still until then, unless the
   * lesson is only something to read. Pilots who know how to fly never see it.
   */
  *teach(id: LessonId, done: (w: World) => boolean, o: { still?: boolean; limit?: number } = {}): Script {
    const { w } = this;
    const { still = true, limit = PATIENCE } = o;
    // Something to try out is more important than something to read.
    if (still) w.lesson = null;
    yield () => w.lesson === null;
    if (!w.lessons.has(id)) return;
    const lesson = { id, still, done: false, since: w.time };
    w.lesson = lesson;
    w.emit({ t: 'lesson', id });
    let alone = false;
    yield () => !w.lessons.has(id) || w.lesson !== lesson || (alone ||= done(w)) || w.time - lesson.since > limit;
    if (w.lesson !== lesson) return;
    if (w.lessons.has(id)) {
      lesson.done = true;
      w.emit({ t: 'lessonDone', id, alone });
      const end = w.time + PRAISE;
      yield () => !w.lessons.has(id) || w.lesson !== lesson || w.time > end;
    }
    if (w.lesson === lesson) w.lesson = null;
  }

  /** Somebody or something new. Waits until the name card is gone. */
  *meet(id: ThreatId, who = 0): Script {
    const { w } = this;
    if (w.known.has(id)) return;
    w.meet(id, who);
    // One step until the card is up, and then until it is down again.
    yield () => w.meeting?.id === id;
    yield () => w.meeting === null;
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

  /** Easy sends smaller groups than Medium, and Hard sends larger ones. One alone stays alone. */
  private crowd(n: number): number {
    return n < 2 ? n : Math.max(1, Math.round(n * this.w.difficulty.crowd));
  }

  /** A group that flies along one of the prepared paths, one ship after the other. */
  *squad(kind: EnemyId, path: PathId, count: number, o: SquadOptions = {}): Script {
    const { gap = 0.24, shooters = 0 } = o;
    const n = this.crowd(count);
    for (let i = 0; i < n; i++) {
      this.w.spawnOnPath(kind, path, {
        mirror: o.mirror ?? false,
        speed: o.speed ?? 23,
        elite: o.elite ?? false,
        offX: (o.x ?? 0) + (o.stagger ?? 0) * (i - (n - 1) / 2),
        offZ: o.z ?? 0,
        shooter: shooters > 0 && i % shooters === 0,
      });
      yield gap;
    }
  }

  /** The same group from both sides at once. */
  *pincer(kind: EnemyId, path: PathId, count: number, o: SquadOptions = {}): Script {
    const { gap = 0.24 } = o;
    const n = this.crowd(count);
    for (let i = 0; i < n; i++) {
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
    const n = this.crowd(spots.length);
    for (let i = 0; i < n; i++) {
      // On Hard there are more ships than places. The others stand further back, between them.
      const k = i % spots.length;
      const next = spots[(k + 1) % spots.length]!;
      const [x, z] = i < spots.length ? spots[k]! : [(spots[k]![0] + next[0]) / 2 + rng.range(-3, 3), spots[k]![1] - 5];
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
  *weavers(all: number, o: { gap?: number; elite?: boolean; swing?: number } = {}): Script {
    const count = this.crowd(all);
    for (let i = 0; i < count; i++) {
      const x = count === 1 ? 0 : -11 + (22 * i) / (count - 1);
      this.w.spawnEnemy('weaver', x, -72, {
        hx: x,
        a: i * 1.7,
        b: o.swing ?? 7,
        y: -12,
        fireT: 1 + i * 0.25,
        elite: o.elite ?? false,
      });
      yield o.gap ?? 0.7;
    }
  }

  /**
   * Pairs with a beam between them. They turn around each other on their way down, `reach` units away from
   * the middle, and every second pair turns the other way.
   */
  *lashes(pairs: number, o: { gap?: number; elite?: boolean; reach?: number } = {}): Script {
    const { w } = this;
    const { reach = 7 } = o;
    for (let i = 0; i < pairs; i++) {
      const x = pairs === 1 ? 0 : (i % 2 === 0 ? -1 : 1) * 8;
      const spec: Partial<Enemy> = { hx: x, hz: -74, y: 11, b: reach, elite: o.elite ?? false };
      const lead = w.spawnEnemy('lash', x, -74, { ...spec, mirror: 1, dist: i % 2 === 0 ? 1 : -1 });
      const mate = w.spawnEnemy('lash', x, -74, { ...spec, mirror: -1, a: lead?.id ?? 0 });
      if (lead && mate) lead.a = mate.id;
      yield o.gap ?? 2.6;
    }
  }

  *sowers(all: number, o: { gap?: number; elite?: boolean } = {}): Script {
    const count = this.crowd(all);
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

  /** Three gates, and all the time in the world to fly through one of them. */
  *gates(): Script {
    const { w } = this;
    yield this.cleared(6);
    w.script.stop('side');
    yield () => w.player.alive && w.player.respawnT <= 0;
    openGates(w);
    yield () => w.offer === null;
    yield 0.8;
  }

  /** Warning, entrance and fight. Ends when the boss is gone. `again` is for somebody who has seen all that. */
  *boss(id: BossId, again = false): Script {
    const { w } = this;
    w.script.stop('side');
    if (!again) {
      w.emit({ t: 'bossWarning', boss: id });
      yield WARNING_TIME;
    }
    startBoss(w, id);
    if (again) w.phaseT = BOSS_INTRO_TIME - RETRY_BOSS_TIME;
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
