import { clamp } from '@/core/math';

/** Refresh rates that screens really have. A measured value is matched to the closest one. */
const REFRESH = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 200, 240, 360] as const;
/** Fewer pictures per second than this do not feel smooth. */
const SLOWEST = 50;
/** A picture smaller than this looks soft. Then showing every second refresh is the better deal. */
const SHARP = 0.8;
/** In the middle of an explosion nobody notices, so it may be softer than that for a few seconds. */
const SOFTEST = 0.62;
const SOFT_TIME = 3;
/** Checks in a row that must ask for a slower rhythm. One busy moment is not a reason. */
const SURE = 3;
/** Seconds before a faster rhythm may be tried again. Doubles after every failure. */
const PATIENCE = 5;
/** Frames that are looked at together. */
const WINDOW = 36;
/** Part of the time for a frame that the graphics card may use. The rest is for the unexpected. */
const FULL = 0.94;
const PLANNED = 0.86;
/** Part of the work that does not depend on the size of the picture. */
const FIXED = 0.3;

const middle = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
};
const cost = (scale: number): number => FIXED + (1 - FIXED) * scale * scale;

/**
 * Keeps the game smooth on any graphics card. It has two tools:
 *
 * - the size of the 3D picture. Menus and text always stay sharp.
 * - the rhythm. A card that needs 10 ms cannot follow a 144 Hz screen, and pictures that stay for
 *   one refresh, then two, then one look like stutter. Drawing on exactly every second refresh
 *   gives a steady 72 pictures per second instead.
 */
export class FramePacer {
  scale = 1;
  /** A new picture is drawn on every n-th refresh of the screen. */
  every = 1;
  /** Refreshes per second of the screen, as far as we have seen. */
  refresh = 60;
  /** Pictures per second. */
  fps = 60;
  /** Off: full size, as fast as possible. */
  enabled = true;
  /** Battery saver: the slowest rhythm that still feels smooth. */
  saver = false;

  private lastRefresh = 0;
  private lastDraw = 0;
  /** Milliseconds between the last two pictures. */
  since = 0;
  private readonly gaps: number[] = [];
  private guess = 0;
  /** Refreshes until the first picture may be drawn. See `ready`. */
  private idle = 30;

  private frames = 0;
  private time = 0;
  private late = 0;
  private readonly gpu: number[] = [];
  /** Seconds until the next change is allowed. */
  private wait = 1;
  /** Seconds until a faster rhythm may be tried (without a clock on the card: a larger picture), and how long to wait after the next failure. */
  private hold = 0;
  private patience = PATIENCE;
  /** The last size that worked, while a larger one is on trial. */
  private good: number | null = null;
  private trial = 0;
  /** Fills up with late pictures and empties slowly. */
  private strain = 0;
  /** Seconds in which everything was fine. */
  private spare = 0;
  /** Seconds in which the picture was softer than it should be. */
  private soft = 0;
  /** Checks in a row in which even the softest picture was too much. */
  private heavy = 0;

  constructor(private readonly min = 0.55) {}

  private get period(): number {
    return 1000 / this.refresh;
  }

  /** The slowest rhythm this screen allows. */
  private get most(): number {
    return Math.max(1, Math.floor((this.refresh + 1) / SLOWEST));
  }

  private get rhythm(): number {
    return this.saver ? this.most : this.enabled ? this.every : 1;
  }

  /** Starts from the beginning, for example after the quality has changed. */
  reset(): void {
    this.scale = 1;
    this.every = 1;
    this.hold = 0;
    this.patience = PATIENCE;
    this.good = null;
    this.clear();
    this.wait = 1;
  }

  /** Forgets the frames so far, for example because another scene starts. */
  skip(): void {
    this.clear();
    this.patience = PATIENCE;
    this.wait = Math.max(this.wait, 0.5);
  }

  private clear(): void {
    this.frames = 0;
    this.time = 0;
    this.late = 0;
    this.strain = 0;
    this.spare = 0;
    this.soft = 0;
    this.heavy = 0;
    this.gpu.length = 0;
  }

  /**
   * Call this on every refresh of the screen. Returns true when it is time to draw.
   * The first few refreshes are only counted, because an idle browser shows the rate most clearly.
   */
  ready(now: number): boolean {
    const gap = now - this.lastRefresh;
    this.lastRefresh = now;
    if (gap > 1 && gap < 100) {
      this.gaps.push(gap);
      if (this.gaps.length >= (this.idle > 0 ? 12 : 48)) this.findRefresh();
    }
    if (this.idle > 0) {
      this.idle--;
      return false;
    }
    const since = now - this.lastDraw;
    if (this.rhythm > 1 && since < (this.rhythm - 0.5) * this.period) return false;
    this.lastDraw = now;
    this.since = since;
    return true;
  }

  private findRefresh(): void {
    // Under load some refreshes are missed, so the short gaps tell the truth.
    const sorted = this.gaps.sort((a, b) => a - b);
    const gap = sorted[Math.floor(sorted.length * (this.idle > 0 ? 0.5 : 0.15))]!;
    this.gaps.length = 0;
    const near = REFRESH.reduce((a, b) => (Math.abs(b - 1000 / gap) < Math.abs(a - 1000 / gap) ? b : a));
    if (this.idle > 0) {
      this.idle = 0;
      this.refresh = near;
      return;
    }
    // Exactly two or three times as long only means that the card is too slow for every refresh.
    const times = gap / this.period;
    if (times > 1.5 && Math.abs(times - Math.round(times)) < 0.06) return;
    // Laptops change the refresh rate when the charger is unplugged. Believe it when it is seen twice.
    if (near !== this.refresh && near === this.guess) {
      this.refresh = near;
      this.every = 1;
      this.good = null;
      this.clear();
      this.wait = Math.max(this.wait, 0.3);
    }
    this.guess = near;
  }

  /**
   * Call this after drawing. `gpuMs` is the time the graphics card needed for one of the last
   * pictures, or null when the browser does not tell. Returns true when `scale` has changed.
   */
  drawn(gpuMs: number | null): boolean {
    const { since } = this;
    if (since > 250) {
      // The tab was in the background or the laptop just woke up.
      this.clear();
      return false;
    }
    this.frames++;
    this.time += since;
    if (since > (this.rhythm + 0.5) * this.period) this.late++;
    if (gpuMs !== null) this.gpu.push(gpuMs);
    this.wait -= since / 1000;
    this.hold -= since / 1000;
    this.trial -= since / 1000;
    this.soft = this.scale < SHARP ? this.soft + since / 1000 : Math.max(0, this.soft - since / 2000);
    if (this.frames < WINDOW) return false;

    this.fps = (1000 * this.frames) / this.time;
    const late = this.late / this.frames;
    const gpu = this.gpu.length >= WINDOW / 4 ? middle(this.gpu) : null;
    const seconds = this.time / 1000;
    this.frames = this.time = this.late = 0;
    this.gpu.length = 0;
    if (!this.enabled || this.wait > 0) return false;

    const before = this.scale;
    if (gpu === null) this.byRhythm(late, seconds);
    else this.byTime(gpu, seconds);
    this.scale = Math.round(clamp(this.scale, this.min, 1) * 50) / 50;
    return this.scale !== before;
  }

  /** The browser tells how long the card worked, so the right size can be calculated. */
  private byTime(gpu: number, seconds: number): void {
    const full = gpu / cost(this.scale);
    /** The size at which a picture is done in time for every n-th refresh. */
    const fit = (every: number): number =>
      Math.sqrt(Math.max(0, ((every * this.period * PLANNED) / full - FIXED) / (1 - FIXED)));
    const time = this.rhythm * this.period;

    const need = fit(this.rhythm);
    this.heavy = need < SOFTEST ? this.heavy + 1 : 0;
    const slower = this.rhythm < this.most && (this.heavy >= SURE || (need < SHARP && this.soft > SOFT_TIME));
    if (gpu > time * FULL || slower) {
      this.spare = 0;
      if (slower) {
        this.every = this.rhythm + 1;
        while (this.every < this.most && fit(this.every) < SHARP) this.every++;
        this.scale = Math.min(1, fit(this.every));
        this.soft = this.heavy = 0;
        this.fail();
        this.wait = 0.8;
      } else {
        // Another size costs nothing, so this can happen often and in small steps.
        this.scale = Math.min(this.scale * 0.97, Math.max(this.scale * 0.75, need));
        this.wait = 0.25;
      }
      return;
    }
    // Faster again, but only when it is sure to work for a while.
    if (this.every > 1 && !this.saver && fit(this.every - 1) >= 0.9) {
      this.spare += seconds;
      if (this.spare > 4 && this.hold <= 0) {
        this.every--;
        this.scale = Math.min(1, fit(this.every));
        this.spare = 0;
        this.wait = 0.8;
      }
      return;
    }
    const room = Math.min(1, need);
    if (room > this.scale + 0.03 || (room === 1 && this.scale < 1)) {
      this.spare += seconds;
      if (this.spare > 0.7) {
        this.scale = Math.min(room, this.scale + 0.06);
        this.spare = 0;
        this.wait = 0.25;
      }
    } else this.spare = 0;
  }

  /** Without a clock on the card only late pictures show that it is too much. */
  private byRhythm(late: number, seconds: number): void {
    this.strain = Math.max(0, this.strain + late - 0.012);
    if (this.strain > 0.25) {
      this.strain = 0;
      this.spare = 0;
      if (this.good !== null && this.trial > 0) {
        // The larger picture was too much, so go back at once and be patient.
        this.scale = this.good;
      } else if (this.scale * 0.9 < SHARP && this.rhythm < this.most) {
        this.every = this.rhythm + 1;
        this.scale = 1;
      } else this.scale *= late > 0.6 ? 0.86 : 0.92;
      if (this.hold <= 0) this.fail();
      this.good = null;
      this.wait = 0.4;
      return;
    }
    if (this.strain > 0) return;
    this.spare += seconds;
    if (this.scale < 1 && this.spare > 6 && this.hold <= 0) {
      this.good = this.scale;
      this.trial = 5;
      this.scale += 0.06;
      this.spare = 0;
      this.wait = 0.2;
    }
  }

  /** Every failed attempt makes the next one wait twice as long. */
  private fail(): void {
    this.hold = this.patience;
    this.patience = Math.min(300, this.patience * 2);
  }
}

/** Asks the graphics card how long it really worked on a frame. Not every browser allows this. */
export class GpuTimer {
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null;
  private readonly waiting: WebGLQuery[] = [];
  private readonly free: WebGLQuery[] = [];
  private active: WebGLQuery | null = null;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.reset();
  }

  /** Starts from the beginning. After a reset of the graphics card nobody will answer the old questions. */
  reset(): void {
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2') as GpuTimer['ext'];
    this.waiting.length = this.free.length = 0;
    this.active = null;
  }

  get supported(): boolean {
    return this.ext !== null;
  }

  begin(): void {
    if (!this.ext || this.active || this.waiting.length > 5) return;
    const q = this.free.pop() ?? this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.active = q;
  }

  end(): void {
    if (!this.ext || !this.active) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.waiting.push(this.active);
    this.active = null;
  }

  /** The next finished measurement in milliseconds, or null if none is ready. */
  read(): number | null {
    const { gl, ext } = this;
    const q = this.waiting[0];
    if (!ext || !q || !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return null;
    this.waiting.shift();
    this.free.push(q);
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) return null;
    return (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
  }
}
