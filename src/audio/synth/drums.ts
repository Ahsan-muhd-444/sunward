import { saturate } from './voice';

export type DrumId =
  | 'kick'
  | 'kickHard'
  | 'snare'
  | 'clap'
  | 'hat'
  | 'open'
  | 'shaker'
  | 'rim'
  | 'tom'
  | 'tomLow'
  | 'metal'
  | 'anvil'
  | 'crash'
  | 'boom'
  | 'reverse';

/** Fixed random numbers, so the drums sound the same every time. */
const noiseSource = (seed: number) => {
  let s = seed | 0;
  return (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return s / 2147483648;
  };
};

/** A simple band filter for shaping noise. */
class Band {
  private s1 = 0;
  private s2 = 0;
  low = 0;
  band = 0;
  high = 0;

  constructor(private readonly sr: number) {}

  run(x: number, cutoff: number, q: number): void {
    const g = Math.tan((Math.PI * Math.min(cutoff, this.sr * 0.45)) / this.sr);
    const k = 1 / q;
    const a1 = 1 / (1 + g * (g + k));
    const v3 = x - this.s2;
    const v1 = a1 * this.s1 + g * a1 * v3;
    const v2 = this.s2 + g * a1 * this.s1 + g * g * a1 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.low = v2;
    this.band = v1 * k;
    this.high = x - k * v1 - v2;
  }
}

type Sample = (t: number, i: number) => number;

const make = (sr: number, seconds: number, peak: number, fn: Sample): Float32Array => {
  const n = Math.floor(seconds * sr);
  const out = new Float32Array(n);
  let top = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    // The last few milliseconds always fade to silence.
    const v = fn(t, i) * Math.min(1, (n - i) / (sr * 0.006));
    out[i] = v;
    top = Math.max(top, Math.abs(v));
  }
  if (top > 0) for (let i = 0; i < n; i++) out[i] = (out[i]! / top) * peak;
  return out;
};

/** A sine that falls from one pitch to another. */
const drop = (sr: number, from: number, to: number, speed: number) => {
  let phase = 0;
  return (t: number): number => {
    phase += (to + (from - to) * Math.exp(-t * speed)) / sr;
    return Math.sin(phase * 6.2832);
  };
};

/** Six square waves that do not fit together: the classic recipe for cymbals. */
const metallic = (sr: number, pitch: number) => {
  const ratios = [2, 3, 4.16, 5.43, 6.79, 8.21];
  return (t: number): number => {
    let v = 0;
    for (const r of ratios) v += ((t * pitch * r) % 1 < 0.5 ? 1 : -1) / 6;
    return t < 0 || sr < 0 ? 0 : v;
  };
};

/** Renders the drum kit once. Playing it back costs next to nothing. */
export const renderDrums = (sr: number): Record<DrumId, Float32Array> => {
  const kick = (from: number, to: number, speed: number, tail: number, click: number, drive: number): Float32Array => {
    const body = drop(sr, from, to, speed);
    const rnd = noiseSource(3);
    const f = new Band(sr);
    return make(sr, 0.5, 0.95, (t) => {
      f.run(rnd(), 3800, 0.8);
      const snap = f.band * Math.exp(-t * 260) * click;
      return saturate((body(t) * Math.exp(-t * tail) + snap) * drive);
    });
  };

  const snare = (() => {
    const rnd = noiseSource(11);
    const f = new Band(sr);
    const low = drop(sr, 290, 182, 42);
    const high = drop(sr, 520, 331, 60);
    return make(sr, 0.42, 0.8, (t) => {
      f.run(rnd(), 1700, 0.7);
      const wires = f.high * Math.exp(-t * 17) * 0.75 + f.band * Math.exp(-t * 28) * 0.6;
      return saturate(low(t) * Math.exp(-t * 21) * 0.95 + high(t) * Math.exp(-t * 34) * 0.4 + wires);
    });
  })();

  const clap = (() => {
    const rnd = noiseSource(23);
    const f = new Band(sr);
    return make(sr, 0.36, 0.7, (t) => {
      f.run(rnd(), 1350, 1.5);
      let e = Math.exp(-Math.max(0, t - 0.03) * 19) * (t > 0.03 ? 1 : 0);
      for (const at of [0, 0.011, 0.021]) if (t >= at) e += Math.exp(-(t - at) * 190) * 0.8;
      return f.band * e;
    });
  })();

  const cymbal = (
    seconds: number,
    fade: number,
    cutoff: number,
    noisy: number,
    peak: number,
    seed: number,
  ): Float32Array => {
    const rnd = noiseSource(seed);
    const f = new Band(sr);
    const m = metallic(sr, 318);
    return make(sr, seconds, peak, (t) => {
      f.run(m(t) * (1 - noisy) + rnd() * noisy, cutoff, 0.9);
      return f.high * Math.exp(-t * fade);
    });
  };

  const tom = (pitch: number): Float32Array => {
    const body = drop(sr, pitch * 1.75, pitch, 17);
    const rnd = noiseSource(41);
    const f = new Band(sr);
    return make(sr, 0.7, 0.85, (t) => {
      f.run(rnd(), 900, 0.8);
      return saturate(body(t) * Math.exp(-t * 7.5) * 1.3 + f.band * Math.exp(-t * 60) * 0.7);
    });
  };

  /** Struck metal: a handful of overtones that do not belong to any key. */
  const struck = (
    pitch: number,
    ratios: readonly number[],
    fade: number,
    seconds: number,
    peak: number,
  ): Float32Array => {
    const rnd = noiseSource(57);
    const f = new Band(sr);
    return make(sr, seconds, peak, (t) => {
      f.run(rnd(), 5200, 1);
      let v = f.band * Math.exp(-t * 130) * 1.3;
      ratios.forEach((r, i) => {
        v += Math.sin(t * pitch * r * 6.2832 + i) * Math.exp(-t * fade * (1 + i * 0.5)) * (1 / (1 + i * 0.45));
      });
      return saturate(v * 0.8);
    });
  };

  const crash = cymbal(2.2, 2.1, 4200, 0.62, 0.55, 71);
  const boomBody = drop(sr, 92, 33, 5.5);
  const boomNoise = noiseSource(83);
  const boomFilter = new Band(sr);

  return {
    kick: kick(168, 47, 31, 8.5, 0.5, 1.5),
    kickHard: kick(230, 44, 36, 7.2, 1, 2.6),
    snare,
    clap,
    hat: cymbal(0.09, 62, 7400, 0.45, 0.4, 5),
    open: cymbal(0.42, 9.5, 6800, 0.5, 0.42, 7),
    shaker: (() => {
      const rnd = noiseSource(13);
      const f = new Band(sr);
      return make(sr, 0.12, 0.34, (t) => {
        f.run(rnd(), 6200, 1.1);
        return f.band * Math.sin(Math.min(1, t / 0.085) * Math.PI) ** 1.5;
      });
    })(),
    rim: struck(810, [1, 2.24], 46, 0.12, 0.6),
    tom: tom(112),
    tomLow: tom(74),
    metal: struck(392, [1, 1.51, 2.37, 3.13, 4.29], 9, 0.8, 0.6),
    anvil: struck(233, [1, 1.78, 2.71, 3.96, 5.2, 7.1], 4.6, 1.5, 0.7),
    crash,
    boom: make(sr, 2.6, 0.95, (t) => {
      boomFilter.run(boomNoise(), 210 + 700 * Math.exp(-t * 7), 0.8);
      return saturate(boomBody(t) * Math.exp(-t * 1.9) * 1.6 + boomFilter.low * Math.exp(-t * 3) * 1.2);
    }),
    reverse: Float32Array.from(crash).reverse(),
  };
};
