import { describe, expect, it } from 'vitest';
import { FramePacer, GpuTimer } from '@/render/adaptive';

interface Laptop {
  /** Milliseconds the graphics card needs for a picture at full size. */
  full: number;
  hz: number;
  /** Whether the browser tells how long the graphics card worked. */
  timer?: boolean;
}

/** Pretends to be a screen, a browser and a graphics card that finishes one picture after the other. */
class Screen {
  private now = 0;
  private busy = 0;
  constructor(private readonly p: FramePacer) {}

  play(seconds: number, { full, hz, timer = true }: Laptop): { scales: number[]; even: number; fps: number } {
    const period = 1000 / hz;
    const start = this.now;
    const shown: number[] = [];
    const scales: number[] = [];
    this.busy = Math.max(this.busy, start);
    for (let n = 0; n < seconds * hz; n++) {
      const now = start + n * period;
      this.now = now + period;
      // The browser stops asking for pictures while the card is far behind.
      if (this.busy - now > period) continue;
      if (!this.p.ready(now)) continue;
      const gpu = full * (0.3 + 0.7 * this.p.scale ** 2);
      this.busy = Math.max(now, this.busy) + gpu;
      shown.push(Math.ceil((this.busy - start) / period - 0.001));
      this.p.drawn(timer ? gpu : null);
      scales.push(this.p.scale);
    }
    // How many refreshes each picture stayed on the screen.
    const stays = shown.slice(1).map((v, i) => v - shown[i]!);
    const usual = [...stays].sort((a, b) => a - b)[Math.floor(stays.length / 2)]!;
    return { scales, even: stays.filter((v) => v === usual).length / stays.length, fps: (shown.length - 1) / seconds };
  }
}
const changes = (scales: number[]): number => scales.filter((s, i) => i > 0 && s !== scales[i - 1]).length;

describe('FramePacer', () => {
  it('leaves a fast graphics card alone', () => {
    const p = new FramePacer();
    const { scales, fps, even } = new Screen(p).play(60, { full: 4, hz: 144 });
    expect(Math.min(...scales)).toBe(1);
    expect(fps).toBeCloseTo(144, 0);
    expect(even).toBe(1);
    expect(p).toMatchObject({ refresh: 144, every: 1 });
  });

  it.each<Laptop & { fps: number; sharp: number }>([
    // The laptop this game was made on, with the weak card: half the rhythm, full size.
    { full: 10, hz: 144, fps: 72, sharp: 1 },
    { full: 10, hz: 144, timer: false, fps: 72, sharp: 1 },
    // Just a little too slow: a slightly smaller picture is enough.
    { full: 7.2, hz: 144, fps: 144, sharp: 0.8 },
    { full: 22, hz: 60, fps: 60, sharp: 0.7 },
    { full: 22, hz: 60, timer: false, fps: 60, sharp: 0.66 },
    { full: 30, hz: 60, fps: 60, sharp: 0.55 },
    { full: 14, hz: 120, fps: 60, sharp: 0.95 },
    { full: 9, hz: 240, fps: 120, sharp: 0.8 },
    { full: 12, hz: 240, fps: 80, sharp: 0.85 },
    { full: 12, hz: 165, fps: 82, sharp: 0.8 },
    { full: 17, hz: 144, timer: false, fps: 72, sharp: 0.8 },
    { full: 12, hz: 240, timer: false, fps: 80, sharp: 0.8 },
  ])('finds an even rhythm: $full ms on a $hz Hz screen, clock $timer', ({ fps, sharp, ...laptop }) => {
    const p = new FramePacer();
    const screen = new Screen(p);
    screen.play(15, laptop);
    const after = screen.play(30, laptop);
    expect(after.even).toBeGreaterThan(0.94);
    expect(Math.abs(after.fps - fps)).toBeLessThan(fps * 0.06);
    expect(p.scale).toBeGreaterThanOrEqual(sharp);
  });

  it('gets through a short burst of fire with a softer picture, at full speed', () => {
    const p = new FramePacer();
    const screen = new Screen(p);
    screen.play(10, { full: 5, hz: 144 });
    const burst = screen.play(2, { full: 9, hz: 144 });
    expect(p.every).toBe(1);
    expect(Math.min(...burst.scales)).toBeGreaterThan(0.6);
    const after = screen.play(6, { full: 5, hz: 144 });
    expect(p).toMatchObject({ every: 1, scale: 1 });
    expect(after.fps).toBeGreaterThan(143);
  });

  it('is not upset by one busy moment', () => {
    // Chrome itself sometimes keeps the card busy, for example when a new kind of text appears.
    const p = new FramePacer();
    const screen = new Screen(p);
    screen.play(5, { full: 4, hz: 144 });
    for (let i = 0; i < 3; i++) {
      screen.play(0.45, { full: 26, hz: 144 });
      expect(p.every).toBe(1);
      screen.play(5, { full: 4, hz: 144 });
      expect(p).toMatchObject({ every: 1, scale: 1 });
    }
  });

  it('finds its rhythm again within seconds when a fight stays heavy', () => {
    const load = { full: 10, hz: 144 };
    // With a clock on the card the picture gets softer first, so no time is lost at all.
    const known = new Screen(new FramePacer());
    known.play(5, { full: 5, hz: 144 });
    known.play(0.8, load);
    expect(known.play(2, load).even).toBeGreaterThan(0.95);
    known.play(1.5, load);
    expect(known.play(5, load).even).toBeGreaterThan(0.95);

    const guessed = new Screen(new FramePacer());
    guessed.play(5, { full: 5, hz: 144, timer: false });
    guessed.play(2.5, { ...load, timer: false });
    expect(guessed.play(5, { ...load, timer: false }).even).toBeGreaterThan(0.95);
  });

  it('never goes below its limit, even on a very slow card', () => {
    const p = new FramePacer(0.6);
    expect(Math.min(...new Screen(p).play(30, { full: 90, hz: 60 }).scales)).toBeCloseTo(0.6);
  });

  it('gives everything back when the fight gets calmer', () => {
    for (const timer of [true, false]) {
      const p = new FramePacer();
      const screen = new Screen(p);
      screen.play(10, { full: 22, hz: 60, timer });
      const low = p.scale;
      screen.play(150, { full: 9, hz: 60, timer });
      expect(low).toBeLessThan(0.9);
      expect(p.scale, `clock ${timer}`).toBe(1);
    }
  });

  it('returns to every refresh when there is a lot of room', () => {
    const p = new FramePacer();
    const screen = new Screen(p);
    screen.play(5, { full: 10, hz: 144 });
    expect(p.every).toBe(2);
    screen.play(40, { full: 4.5, hz: 144 });
    expect(p.every).toBe(1);
  });

  it('does not flicker between two sizes', () => {
    for (const timer of [true, false]) {
      for (const hz of [60, 144]) {
        for (const full of [6.2, 6.8, 7.5, 9, 13, 15, 16.5, 17, 18, 20, 24]) {
          const screen = new Screen(new FramePacer());
          screen.play(20, { full, hz, timer });
          const minute = screen.play(60, { full, hz, timer });
          expect(changes(minute.scales), `${full} ms, ${hz} Hz, clock ${timer}`).toBeLessThanOrEqual(6);
        }
      }
    }
  });

  it('notices when the charger is unplugged and the screen gets slower', () => {
    const p = new FramePacer();
    const screen = new Screen(p);
    screen.play(5, { full: 10, hz: 144 });
    expect(p.refresh).toBe(144);
    const after = screen.play(8, { full: 10, hz: 60 });
    expect(p).toMatchObject({ refresh: 60, every: 1, scale: 1 });
    expect(after.fps).toBeGreaterThan(55);
    screen.play(5, { full: 10, hz: 144 });
    expect(p.refresh).toBe(144);
  });

  it('battery saver halves a fast screen and leaves a 60 Hz screen alone', () => {
    for (const [hz, fps] of [
      [60, 60],
      [120, 60],
      [144, 72],
      [240, 60],
    ] as const) {
      const p = new FramePacer();
      p.saver = true;
      const screen = new Screen(p);
      screen.play(3, { full: 3, hz });
      expect(screen.play(5, { full: 3, hz }).fps, `${hz} Hz`).toBeCloseTo(fps, 0);
    }
  });

  it('starts to draw even if the browser gives no useful times', () => {
    const p = new FramePacer();
    let drawn = 0;
    for (let i = 0; i < 40; i++) if (p.ready(i * 500)) drawn++;
    expect(drawn).toBeGreaterThan(5);
  });

  it('ignores the time in the background', () => {
    const p = new FramePacer();
    const screen = new Screen(p);
    screen.play(5, { full: 8, hz: 60 });
    p.ready(9_000_000);
    expect(p.drawn(null)).toBe(false);
    expect(p.scale).toBe(1);
  });

  it('does nothing when it is turned off, but still counts frames', () => {
    const p = new FramePacer();
    p.enabled = false;
    new Screen(p).play(10, { full: 45, hz: 60 });
    expect(p).toMatchObject({ scale: 1, every: 1 });
    expect(p.fps).toBeLessThan(25);
  });
});

describe('GpuTimer', () => {
  /** A graphics card that answers every question two frames later. After a reset it does not know old questions. */
  const fakeCard = (supported = true) => {
    let life = 0;
    let frame = 0;
    const strange: string[] = [];
    const born = new Map<object, { life: number; frame: number }>();
    const known = (q: object, what: string): void => {
      if (born.get(q)!.life !== life) strange.push(what);
    };
    const gl = {
      QUERY_RESULT_AVAILABLE: 1,
      QUERY_RESULT: 2,
      getExtension: () => (supported ? { TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 } : null),
      createQuery: () => {
        const q = {};
        born.set(q, { life, frame });
        return q;
      },
      beginQuery: (_: number, q: object) => {
        known(q, 'begin');
        born.get(q)!.frame = frame;
      },
      endQuery: () => frame++,
      getParameter: () => false,
      getQueryParameter: (q: object, what: number) => {
        known(q, 'read');
        return what === 1 ? frame - born.get(q)!.frame >= 2 : 5_000_000;
      },
    };
    return { gl: gl as unknown as WebGL2RenderingContext, strange, reset: () => life++ };
  };
  const frames = (timer: GpuTimer, n: number): number[] => {
    const times: number[] = [];
    for (let i = 0; i < n; i++) {
      timer.begin();
      timer.end();
      const ms = timer.read();
      if (ms !== null) times.push(ms);
    }
    return times;
  };

  it('tells how long the graphics card worked on a picture', () => {
    const { gl } = fakeCard();
    const times = frames(new GpuTimer(gl), 20);
    expect(times.length).toBeGreaterThan(15);
    expect(times[0]).toBe(5);
  });

  it('measures again after the graphics card was reset, without asking for the old answers', () => {
    const { gl, strange, reset } = fakeCard();
    const timer = new GpuTimer(gl);
    frames(timer, 10);
    reset();
    timer.reset();
    expect(frames(timer, 20).length).toBeGreaterThan(15);
    expect(strange).toEqual([]);
  });

  it('stays quiet in a browser that does not allow it', () => {
    const { gl } = fakeCard(false);
    const timer = new GpuTimer(gl);
    expect(timer.supported).toBe(false);
    expect(frames(timer, 10)).toEqual([]);
  });
});
