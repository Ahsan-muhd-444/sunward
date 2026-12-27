/**
 * Waveforms without aliasing. A plain digital saw contains overtones above what a computer can
 * play, and they fold back as harsh noise. So every waveform exists once per octave, with just
 * as many overtones as fit.
 */
export const TABLE_SIZE = 2048;
const MASK = TABLE_SIZE - 1;
const LOWEST = 20;
const OCTAVES = 11;

export type Wave = 'saw' | 'square' | 'triangle' | 'reed' | 'sine';

const SINE = new Float32Array(TABLE_SIZE + 1);
for (let i = 0; i <= TABLE_SIZE; i++) SINE[i] = Math.sin((i / TABLE_SIZE) * Math.PI * 2);

/** Strength of overtone `k`. */
const PARTIALS: Record<Wave, (k: number) => number> = {
  saw: (k) => 1 / k,
  square: (k) => (k % 2 === 1 ? 1 / k : 0),
  triangle: (k) => (k % 2 === 1 ? (k % 4 === 1 ? 1 : -1) / (k * k) : 0),
  // Between a brass section and an organ: strong low overtones, soft top.
  reed: (k) => (1 / k ** 1.25) * (k % 2 === 1 ? 1 : 0.55) * Math.exp(-k / 26),
  sine: (k) => (k === 1 ? 1 : 0),
};

export class Tables {
  private readonly sets = new Map<Wave, Float32Array[]>();

  constructor(private readonly sampleRate: number) {}

  get(wave: Wave): Float32Array[] {
    let set = this.sets.get(wave);
    if (!set) {
      set = this.build(PARTIALS[wave]);
      this.sets.set(wave, set);
    }
    return set;
  }

  /** The table for a frequency. */
  static octave(freq: number): number {
    return Math.max(0, Math.min(OCTAVES - 1, Math.floor(Math.log2(freq / LOWEST))));
  }

  private build(strength: (k: number) => number): Float32Array[] {
    const out: Float32Array[] = [];
    let scale = 0;
    for (let o = 0; o < OCTAVES; o++) {
      const highest = LOWEST * 2 ** (o + 1);
      const count = Math.max(1, Math.min(TABLE_SIZE / 2 - 1, Math.floor((this.sampleRate * 0.47) / highest)));
      // One extra sample at the end saves a wrap-around when interpolating.
      const t = new Float32Array(TABLE_SIZE + 1);
      for (let k = 1; k <= count; k++) {
        const s = strength(k);
        if (s === 0) continue;
        // Fading the last overtones avoids ringing at the edges of the wave.
        const a = s * Math.cos((k / (count + 1)) * Math.PI * 0.5) ** 0.5;
        for (let i = 0; i < TABLE_SIZE; i++) t[i] = t[i]! + SINE[(i * k) & MASK]! * a;
      }
      if (o === 0) for (const v of t) scale = Math.max(scale, Math.abs(v));
      for (let i = 0; i < TABLE_SIZE; i++) t[i] = t[i]! / scale;
      t[TABLE_SIZE] = t[0]!;
      out.push(t);
    }
    return out;
  }
}

export { SINE };
