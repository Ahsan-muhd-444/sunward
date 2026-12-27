import { saturate } from '../synth/voice';

export interface Tone {
  /** Start in seconds. */
  at?: number;
  wave?: 'sine' | 'triangle' | 'saw' | 'square';
  from: number;
  /** Pitch at the end, and how fast it gets there. */
  to?: number;
  bend?: number;
  attack?: number;
  hold?: number;
  /** Time until the tone has nearly faded away. */
  decay: number;
  gain?: number;
  /** A second sine that bends the first one: ratio, depth, fade time. Makes bells and lasers. */
  fm?: readonly [number, number, number];
  /** Speed in Hz and depth in cents. */
  wobble?: readonly [number, number];
}

export interface Noise {
  at?: number;
  type?: 'low' | 'band' | 'high';
  from: number;
  to?: number;
  bend?: number;
  q?: number;
  attack?: number;
  hold?: number;
  decay: number;
  gain?: number;
  /** 0 is a steady hiss, 1 only a few loose crackles. */
  sparse?: number;
}

/** A canvas for one sound. Layers are added on top of each other. */
export class Canvas {
  readonly data: Float32Array;
  private seed: number;

  constructor(
    readonly sr: number,
    readonly seconds: number,
    seed = 1,
  ) {
    this.data = new Float32Array(Math.ceil(seconds * sr));
    this.seed = Math.imul(seed + 17, 2654435761) | 0;
  }

  private random(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return this.seed / 2147483648;
  }

  tone(o: Tone): this {
    const { data, sr } = this;
    const {
      at = 0,
      wave = 'sine',
      from,
      to = from,
      bend = 0.05,
      attack = 0.002,
      hold = 0,
      decay,
      gain = 1,
      fm,
      wobble,
    } = o;
    const start = Math.round(at * sr);
    let phase = 0;
    let modPhase = 0;
    for (let i = start; i < data.length; i++) {
      const t = (i - start) / sr;
      const env = t < attack ? t / attack : Math.exp((-4.6 * Math.max(0, t - attack - hold)) / decay);
      if (t > attack + hold + decay * 1.7) break;
      let f = to + (from - to) * Math.exp(-t / bend);
      if (wobble) f *= 2 ** ((Math.sin(t * wobble[0] * 6.2832) * wobble[1]) / 1200);
      const step = f / sr;
      phase += step;
      let v: number;
      if (fm) {
        modPhase += step * fm[0];
        v = Math.sin(phase * 6.2832 + Math.sin(modPhase * 6.2832) * fm[1] * Math.exp((-4.6 * t) / fm[2]));
      } else if (wave === 'sine') v = Math.sin(phase * 6.2832);
      else {
        const p = phase % 1;
        if (wave === 'triangle') v = 4 * Math.abs(p - 0.5) - 1;
        else if (wave === 'saw') v = 2 * p - 1 - blep(p, step);
        else v = (p < 0.5 ? 1 : -1) + blep(p, step) - blep((p + 0.5) % 1, step);
      }
      data[i]! += v * env * gain;
    }
    return this;
  }

  noise(o: Noise): this {
    const { data, sr } = this;
    const {
      at = 0,
      type = 'low',
      from,
      to = from,
      bend = 0.1,
      q = 0.8,
      attack = 0.001,
      hold = 0,
      decay,
      gain = 1,
      sparse = 0,
    } = o;
    const start = Math.round(at * sr);
    const k = 1 / q;
    let s1 = 0;
    let s2 = 0;
    for (let i = start; i < data.length; i++) {
      const t = (i - start) / sr;
      if (t > attack + hold + decay * 1.7) break;
      const env = t < attack ? t / attack : Math.exp((-4.6 * Math.max(0, t - attack - hold)) / decay);
      let x = this.random();
      if (sparse > 0) x = Math.abs(x) > sparse ? x * (1 + sparse * 6) : 0;
      const cutoff = to + (from - to) * Math.exp(-t / bend);
      const g = Math.tan((Math.PI * Math.min(cutoff, sr * 0.44)) / sr);
      const a1 = 1 / (1 + g * (g + k));
      const v3 = x - s2;
      const v1 = a1 * s1 + g * a1 * v3;
      const v2 = s2 + g * a1 * s1 + g * g * a1 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      data[i]! += (type === 'low' ? v2 : type === 'band' ? v1 * k : x - k * v1 - v2) * env * gain;
    }
    return this;
  }

  /** Overloads everything drawn so far, which makes it louder and rougher. */
  drive(amount: number): this {
    const { data } = this;
    for (let i = 0; i < data.length; i++) data[i] = saturate(data[i]! * amount);
    return this;
  }

  /** Repeats the sound more and more quietly. */
  echo(time: number, level: number): this {
    const { data, sr } = this;
    const d = Math.round(time * sr);
    for (let i = d; i < data.length; i++) data[i]! += data[i - d]! * level;
    return this;
  }

  /** Joins the end to the start without a click, for sounds that repeat. Gets shorter by `overlap`. */
  loop(overlap: number, peak: number): Float32Array {
    const n = Math.round(overlap * this.sr);
    const out = this.data.slice(0, this.data.length - n);
    for (let i = 0; i < n; i++) {
      const k = (i / n) * (Math.PI / 2);
      out[i] = out[i]! * Math.sin(k) + this.data[out.length + i]! * Math.cos(k);
    }
    return normalise(out, peak);
  }

  done(peak = 0.9): Float32Array {
    const { data, sr } = this;
    const fade = Math.min(data.length, Math.round(sr * 0.01));
    for (let i = 0; i < fade; i++) data[data.length - 1 - i]! *= i / fade;
    return normalise(data, peak);
  }
}

const normalise = (data: Float32Array, peak: number): Float32Array => {
  let top = 0;
  for (const v of data) top = Math.max(top, Math.abs(v));
  if (top > 0) for (let i = 0; i < data.length; i++) data[i] = (data[i]! / top) * peak;
  return data;
};

/** Rounds the corners of saw and square waves, which would otherwise sound scratchy. */
const blep = (p: number, step: number): number => {
  if (p < step) {
    const t = p / step;
    return t + t - t * t - 1;
  }
  if (p > 1 - step) {
    const t = (p - 1) / step;
    return t * t + t + t + 1;
  }
  return 0;
};
