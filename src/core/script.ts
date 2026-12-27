/**
 * Coroutine runner for waves and boss attacks.
 *
 * A script is a generator. It yields a number to wait that many seconds, or a function to
 * wait until that function returns true. This keeps long timed sequences readable:
 *
 *   function* attack() {
 *     telegraph();
 *     yield 0.8;
 *     fire();
 *     yield () => allShotsGone();
 *   }
 */
export type Wait = number | (() => boolean);
export type Script = Generator<Wait, void, void>;

interface Track {
  script: Script;
  tag: string;
  wait: number;
  until: (() => boolean) | null;
  done: boolean;
}

/** Stops a broken script from freezing the game by yielding 0 forever. */
const MAX_STEPS_PER_UPDATE = 1000;

export class ScriptRunner {
  private tracks: Track[] = [];
  private active: Track | null = null;

  start(script: Script, tag = ''): void {
    this.tracks.push({ script, tag, wait: 0, until: null, done: false });
  }

  /** Ends all scripts with this name. They get the chance to clean up in a `finally`. */
  stop(tag: string): void {
    for (const t of this.tracks) {
      if (t.tag !== tag || t.done) continue;
      t.done = true;
      // A script cannot end itself this way while it is running.
      if (t !== this.active) t.script.return();
    }
  }

  stopAll(): void {
    for (const t of this.tracks) t.done = true;
    this.tracks.length = 0;
  }

  running(tag: string): boolean {
    return this.tracks.some((t) => !t.done && t.tag === tag);
  }

  get idle(): boolean {
    return this.tracks.every((t) => t.done);
  }

  update(dt: number): void {
    // Scripts may start new scripts. Those begin on the next update.
    const current = this.tracks.slice();
    for (const track of current) {
      if (track.done) continue;
      this.active = track;
      this.advance(track, dt);
    }
    this.active = null;
    this.tracks = this.tracks.filter((t) => !t.done);
  }

  private advance(track: Track, dt: number): void {
    if (track.until) {
      if (!track.until()) return;
      track.until = null;
      track.wait = 0;
    } else {
      track.wait -= dt;
    }
    for (let i = 0; i < MAX_STEPS_PER_UPDATE; i++) {
      if (track.done || track.until || track.wait > 1e-9) return;
      const { value, done } = track.script.next();
      if (done) {
        track.done = true;
        return;
      }
      if (typeof value === 'function') track.until = value;
      // Adding keeps the leftover time, so long scripts do not drift.
      else track.wait += Math.max(0, value);
    }
    throw new Error(`Script "${track.tag}" never waits`);
  }
}
