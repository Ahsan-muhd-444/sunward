import { frequency } from './theory';
import { SINE, TABLE_SIZE, Tables, type Wave } from './tables';

/** Everything that makes up the sound of one instrument. */
export interface Patch {
  wave: Wave;
  /** Copies of the oscillator, slightly out of tune with each other. */
  unison: number;
  /** Cents between the lowest and the highest copy. */
  detune: number;
  /** 0..1 how far the copies are spread between left and right. */
  width: number;
  /** Level of a sine one octave below. */
  sub: number;
  noise: number;
  /** Bell-like overtones: ratio, depth and fade time in seconds. Uses sines instead of `wave`. */
  bell: readonly [number, number, number] | null;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  /** Low-pass filter in Hz, and how much it follows the pitch (0..1). */
  cutoff: number;
  follow: number;
  /** Octaves the filter opens at the start of a note, and how long it takes to close. */
  sweep: number;
  sweepTime: number;
  resonance: number;
  /** Two filters in a row, for basses. */
  steep: boolean;
  drive: number;
  /** Cents and speed. */
  vibrato: number;
  vibratoRate: number;
  /** Seconds to slide from the last note. */
  glide: number;
  gain: number;
  pan: number;
  reverb: number;
  delay: number;
  /** How much the kick drum pushes this sound down for a moment. */
  duck: number;
  /** Octaves the filter opens between a calm and a wild fight. */
  heat: number;
}

const BASE: Patch = {
  wave: 'saw',
  unison: 1,
  detune: 0,
  width: 0.5,
  sub: 0,
  noise: 0,
  bell: null,
  attack: 0.005,
  decay: 0.2,
  sustain: 0.6,
  release: 0.15,
  cutoff: 4000,
  follow: 0.3,
  sweep: 0,
  sweepTime: 0.2,
  resonance: 0.8,
  steep: false,
  drive: 0,
  vibrato: 0,
  vibratoRate: 5.2,
  glide: 0,
  gain: 0.3,
  pan: 0,
  reverb: 0.2,
  delay: 0,
  duck: 0,
  heat: 0.5,
};

export const patch = (values: Partial<Patch>): Patch => ({ ...BASE, ...values });

const MAX_UNISON = 7;
/** Longest block a voice can render at once. */
export const BLOCK = 64;

const left = new Float32Array(BLOCK);
const right = new Float32Array(BLOCK);

/** Soft limit, similar to a tube amplifier. */
export const saturate = (x: number): number => {
  if (x > 3) return 1;
  if (x < -3) return -1;
  const s = x * x;
  return (x * (27 + s)) / (27 + 9 * s);
};

/** One playing note. */
export class Voice {
  active = false;
  /** Used to replace the oldest note when all voices are busy. */
  age = 0;
  midi = 0;
  private patch: Patch = BASE;
  private tables: Float32Array[] = [];
  private readonly phase = new Float64Array(MAX_UNISON);
  private readonly ratio = new Float64Array(MAX_UNISON);
  private readonly panL = new Float32Array(MAX_UNISON);
  private readonly panR = new Float32Array(MAX_UNISON);
  private subPhase = 0;
  private freq = 440;
  private fromFreq = 440;
  private glideLeft = 0;
  private velocity = 1;
  private gate = 0;
  private stage: 'attack' | 'decay' | 'release' = 'attack';
  private env = 0;
  private sweep = 0;
  private bellEnv = 0;
  private lfo = 0;
  private time = 0;
  /** Filter memory, two poles for each side, twice for steep patches. */
  private readonly z = new Float64Array(8);
  private seed = 1;

  constructor(
    private readonly sampleRate: number,
    private readonly bank: Tables,
  ) {}

  /** `gate` is the length in samples until the note is let go. */
  start(p: Patch, midi: number, velocity: number, gate: number, from: number | null = null): void {
    const fresh = !this.active;
    this.patch = p;
    this.tables = this.bank.get(p.wave);
    this.midi = midi;
    this.freq = frequency(midi);
    this.fromFreq = from !== null && p.glide > 0 ? frequency(from) : this.freq;
    this.glideLeft = from !== null ? p.glide : 0;
    this.velocity = velocity;
    this.gate = gate;
    this.stage = 'attack';
    this.sweep = 1;
    this.bellEnv = 1;
    this.age = 0;
    this.time = 0;
    this.lfo = 0;
    if (fresh) {
      this.env = 0;
      this.z.fill(0);
      this.subPhase = 0;
    }
    this.active = true;
    const n = p.unison;
    for (let i = 0; i < n; i++) {
      const at = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
      this.ratio[i] = 2 ** ((at * p.detune * 0.5) / 1200);
      // Neighbouring copies go to opposite sides, which sounds wide but balanced.
      const side = n === 1 ? 0 : (i % 2 === 0 ? 1 : -1) * (0.35 + 0.65 * Math.abs(at)) * p.width;
      this.panL[i] = Math.cos(((side + 1) * Math.PI) / 4) / Math.sqrt(n);
      this.panR[i] = Math.sin(((side + 1) * Math.PI) / 4) / Math.sqrt(n);
      // Every copy starts somewhere else, otherwise all notes begin with the same click.
      if (fresh) this.phase[i] = ((i * 0.618 + midi * 0.13) % 1) * TABLE_SIZE;
    }
  }

  release(): void {
    this.gate = 0;
  }

  /** Adds `n` samples to the output. `open` shifts the filter in octaves. */
  render(outL: Float32Array, outR: Float32Array, n: number, open: number): void {
    const p = this.patch;
    const sr = this.sampleRate;
    const block = n / sr;
    this.age++;
    this.time += block;

    // Pitch: slide and vibrato, updated once per block.
    let freq = this.freq;
    if (this.glideLeft > 0) {
      this.glideLeft = Math.max(0, this.glideLeft - block);
      const k = this.glideLeft / p.glide;
      freq = this.freq * (this.fromFreq / this.freq) ** (k * k);
    }
    if (p.vibrato > 0) {
      this.lfo += block * p.vibratoRate;
      const fade = Math.min(1, Math.max(0, this.time - 0.18) * 3);
      freq *= 2 ** ((Math.sin(this.lfo * 6.2832) * p.vibrato * fade) / 1200);
    }
    const step = (freq * TABLE_SIZE) / sr;

    left.fill(0, 0, n);
    right.fill(0, 0, n);
    if (p.bell) this.renderBell(n, step, p.bell);
    else this.renderWave(n, step, freq);
    if (p.sub > 0) {
      let ph = this.subPhase;
      const inc = step * 0.5;
      for (let i = 0; i < n; i++) {
        const v = SINE[ph | 0]! * p.sub * 0.8;
        left[i]! += v;
        right[i]! += v;
        ph += inc;
        if (ph >= TABLE_SIZE) ph -= TABLE_SIZE;
      }
      this.subPhase = ph;
    }
    if (p.noise > 0) {
      let s = this.seed;
      for (let i = 0; i < n; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) | 0;
        const v = (s / 2147483648) * p.noise;
        left[i]! += v;
        right[i]! += v;
      }
      this.seed = s;
    }

    this.sweep *= Math.exp(-block / Math.max(0.005, p.sweepTime * 0.4));
    const cutoff =
      p.cutoff *
      (this.freq / 261.6) ** p.follow *
      2 ** (p.sweep * this.sweep * (0.5 + 0.5 * this.velocity) + open * p.heat);
    this.filter(left, n, cutoff, p.resonance, 0);
    this.filter(right, n, cutoff, p.resonance, 2);
    if (p.steep) {
      this.filter(left, n, cutoff, 0.7, 4);
      this.filter(right, n, cutoff, 0.7, 6);
    }
    this.amplify(outL, outR, n);
  }

  private renderWave(n: number, step: number, freq: number): void {
    const table = this.tables[Tables.octave(freq * 1.03)]!;
    const { unison } = this.patch;
    for (let u = 0; u < unison; u++) {
      let ph = this.phase[u]!;
      const inc = step * this.ratio[u]!;
      const gl = this.panL[u]!;
      const gr = this.panR[u]!;
      for (let i = 0; i < n; i++) {
        const at = ph | 0;
        const a = table[at]!;
        const v = a + (table[at + 1]! - a) * (ph - at);
        left[i]! += v * gl;
        right[i]! += v * gr;
        ph += inc;
        if (ph >= TABLE_SIZE) ph -= TABLE_SIZE;
      }
      this.phase[u] = ph;
    }
  }

  /** One sine bends the phase of another: glassy at the start, pure at the end. */
  private renderBell(n: number, step: number, bell: readonly [number, number, number]): void {
    const [ratio, depth, fade] = bell;
    const { unison } = this.patch;
    const drop = Math.exp(-1 / (fade * this.sampleRate));
    const begin = this.bellEnv;
    for (let u = 0; u < unison; u++) {
      let ph = this.phase[u]!;
      let env = begin;
      const inc = step * this.ratio[u]!;
      const gl = this.panL[u]!;
      const gr = this.panR[u]!;
      const amount = (depth * TABLE_SIZE) / 6.2832;
      for (let i = 0; i < n; i++) {
        const mod = SINE[((ph * ratio) | 0) & (TABLE_SIZE - 1)]! * env * amount;
        const v = SINE[((ph + mod) | 0) & (TABLE_SIZE - 1)]!;
        left[i]! += v * gl;
        right[i]! += v * gr;
        env *= drop;
        ph += inc;
        // Ratios are multiples of a half, so the phase may only wrap after two rounds.
        if (ph >= TABLE_SIZE * 2) ph -= TABLE_SIZE * 2;
      }
      this.phase[u] = ph;
      if (u === unison - 1) this.bellEnv = env;
    }
  }

  /** State variable low-pass filter (Zavalishin). Stays stable when the cutoff moves fast. */
  private filter(x: Float32Array, n: number, cutoff: number, q: number, at: number): void {
    const { z } = this;
    const g = Math.tan((Math.PI * Math.min(cutoff, this.sampleRate * 0.42)) / this.sampleRate);
    const k = 1 / q;
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    let s1 = z[at]!;
    let s2 = z[at + 1]!;
    for (let i = 0; i < n; i++) {
      const v3 = x[i]! - s2;
      const v1 = a1 * s1 + a2 * v3;
      const v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      x[i] = v2;
    }
    z[at] = s1;
    z[at + 1] = s2;
  }

  private amplify(outL: Float32Array, outR: Float32Array, n: number): void {
    const p = this.patch;
    const sr = this.sampleRate;
    const up = 1 / Math.max(1, p.attack * sr);
    const down = 1 - Math.exp(-1 / Math.max(1, p.decay * sr * 0.45));
    const off = 1 - Math.exp(-1 / Math.max(1, p.release * sr * 0.3));
    const vol = this.velocity;
    const drive = 1 + p.drive * 5;
    const makeup = p.drive > 0 ? 1 / (1 + p.drive * 1.6) : 1;
    let { env, gate, stage } = this;
    for (let i = 0; i < n; i++) {
      if (gate <= 0) stage = 'release';
      gate--;
      if (stage === 'attack') {
        env += up;
        if (env >= 1) {
          env = 1;
          stage = 'decay';
        }
      } else if (stage === 'decay') env += (p.sustain - env) * down;
      else env += -env * off;
      const a = env * vol;
      if (p.drive > 0) {
        outL[i]! += saturate(left[i]! * a * drive) * makeup;
        outR[i]! += saturate(right[i]! * a * drive) * makeup;
      } else {
        outL[i]! += left[i]! * a;
        outR[i]! += right[i]! * a;
      }
    }
    this.env = env;
    this.gate = gate;
    this.stage = stage;
    if (stage === 'release' && env < 0.0004) this.active = false;
  }
}
