/** Room and echo, shared by all instruments. */

const LINES = 8;
/** Echo times in milliseconds. They share no common factor, so no tone sticks out. */
const TIMES = [31.3, 37.9, 42.1, 47.3, 53.9, 61.1, 68.3, 76.7];

class AllPass {
  private readonly buffer: Float32Array;
  private at = 0;

  constructor(
    length: number,
    private readonly gain: number,
  ) {
    this.buffer = new Float32Array(Math.max(1, Math.round(length)));
  }

  run(x: number): number {
    const { buffer, gain } = this;
    const old = buffer[this.at]!;
    const y = old - gain * x;
    buffer[this.at] = x + gain * y;
    this.at = (this.at + 1) % buffer.length;
    return y;
  }
}

/** A large hall: eight echoes that feed each other. */
export class Reverb {
  private readonly lines: Float32Array[];
  private readonly at = new Int32Array(LINES);
  private readonly gain = new Float32Array(LINES);
  private readonly dull = new Float32Array(LINES);
  private readonly out = new Float32Array(LINES);
  private readonly smearL: AllPass[];
  private readonly smearR: AllPass[];
  private readonly before: Float32Array;
  private beforeAt = 0;

  /** `seconds` is the time until the room is silent. `damp` 0..1 makes the tail darker. */
  constructor(
    sampleRate: number,
    seconds = 3.2,
    private readonly damp = 0.42,
  ) {
    this.lines = TIMES.map((ms) => new Float32Array(Math.round((ms / 1000) * sampleRate)));
    this.lines.forEach((l, i) => (this.gain[i] = 10 ** ((-3 * l.length) / (seconds * sampleRate))));
    this.smearL = [4.7, 3.6, 12.7].map((ms) => new AllPass((ms / 1000) * sampleRate, 0.62));
    this.smearR = [5.1, 3.9, 11.3].map((ms) => new AllPass((ms / 1000) * sampleRate, 0.62));
    this.before = new Float32Array(Math.round(0.022 * sampleRate) * 2);
  }

  process(inL: Float32Array, inR: Float32Array, outL: Float32Array, outR: Float32Array, n: number): void {
    const { lines, at, gain, dull, out, before, damp } = this;
    for (let i = 0; i < n; i++) {
      // A short gap before the room answers keeps the instruments clear.
      let l = before[this.beforeAt]!;
      let r = before[this.beforeAt + 1]!;
      before[this.beforeAt] = inL[i]!;
      before[this.beforeAt + 1] = inR[i]!;
      this.beforeAt = (this.beforeAt + 2) % before.length;
      for (const a of this.smearL) l = a.run(l);
      for (const a of this.smearR) r = a.run(r);

      let sum = 0;
      for (let k = 0; k < LINES; k++) {
        const v = lines[k]![at[k]!]!;
        // Every echo loses some of its highs, like in a real room.
        dull[k]! += (v - dull[k]!) * (1 - damp);
        out[k] = dull[k]! * gain[k]!;
        sum += out[k]!;
      }
      sum *= 2 / LINES;
      for (let k = 0; k < LINES; k++) {
        const line = lines[k]!;
        line[at[k]!] = out[k]! - sum + (k % 2 === 0 ? l : r) * 0.35;
        at[k] = (at[k]! + 1) % line.length;
      }
      outL[i]! += out[0]! + out[2]! - out[4]! + out[6]!;
      outR[i]! += out[1]! - out[3]! + out[5]! + out[7]!;
    }
  }
}

/** Echo that jumps between left and right in time with the music. */
export class Echo {
  private readonly left: Float32Array;
  private readonly right: Float32Array;
  private at = 0;
  private lowL = 0;
  private lowR = 0;
  private cutL = 0;
  private cutR = 0;
  /** Samples between two repeats. */
  time: number;

  constructor(
    private readonly sampleRate: number,
    private readonly feedback = 0.42,
  ) {
    this.left = new Float32Array(sampleRate * 2);
    this.right = new Float32Array(sampleRate * 2);
    this.time = sampleRate * 0.36;
  }

  process(inL: Float32Array, inR: Float32Array, outL: Float32Array, outR: Float32Array, n: number): void {
    const { left, right, feedback, sampleRate } = this;
    const size = left.length;
    const d = Math.max(1, Math.min(size - 1, Math.round(this.time)));
    const soft = 1 - Math.exp((-6.2832 * 3600) / sampleRate);
    const thin = 1 - Math.exp((-6.2832 * 260) / sampleRate);
    for (let i = 0; i < n; i++) {
      const from = (this.at - d + size) % size;
      const l = left[from]!;
      const r = right[from]!;
      outL[i]! += l;
      outR[i]! += r;
      // Repeats get darker and thinner, so they stay behind the melody.
      this.lowL += (r * feedback - this.lowL) * soft;
      this.lowR += (l * feedback - this.lowR) * soft;
      this.cutL += (this.lowL - this.cutL) * thin;
      this.cutR += (this.lowR - this.cutR) * thin;
      left[this.at] = inL[i]! + this.lowL - this.cutL;
      right[this.at] = inR[i]! * 0.6 + this.lowR - this.cutR;
      this.at = (this.at + 1) % size;
    }
  }
}

/** Second-order shelf filter: turns everything above or below a frequency up or down. */
class Shelf {
  private readonly c: readonly [number, number, number, number, number];
  private readonly z = new Float64Array(4);

  constructor(sampleRate: number, type: 'low' | 'high', freq: number, db: number) {
    const a = 10 ** (db / 40);
    const w = (2 * Math.PI * freq) / sampleRate;
    const cos = Math.cos(w);
    const alpha = (Math.sin(w) / 2) * Math.SQRT2;
    const k = 2 * Math.sqrt(a) * alpha;
    const s = type === 'low' ? 1 : -1;
    const a0 = a + 1 + s * (a - 1) * cos + k;
    this.c = [
      (a * (a + 1 - s * (a - 1) * cos + k)) / a0,
      (s * 2 * a * (a - 1 - s * (a + 1) * cos)) / a0,
      (a * (a + 1 - s * (a - 1) * cos - k)) / a0,
      (s * -2 * (a - 1 + s * (a + 1) * cos)) / a0,
      (a + 1 + s * (a - 1) * cos - k) / a0,
    ];
  }

  /** `at` is 0 for the left and 2 for the right channel. */
  run(x: number, at: number): number {
    const { c, z } = this;
    const y = c[0] * x + z[at]!;
    z[at] = c[1] * x - c[3] * y + z[at + 1]!;
    z[at + 1] = c[2] * x - c[4] * y;
    return y;
  }
}

/** Last step of the mix: clearer highs, a tighter low end and a steady loudness. */
export class Master {
  private readonly low: Shelf;
  private readonly high: Shelf;
  private readonly air: Shelf;
  private readonly cut: number;
  private readonly up: number;
  private readonly down: number;
  private dcL = 0;
  private dcR = 0;
  private level = 0;

  constructor(sampleRate: number) {
    this.low = new Shelf(sampleRate, 'low', 115, -2.6);
    this.high = new Shelf(sampleRate, 'high', 1900, 5.2);
    this.air = new Shelf(sampleRate, 'high', 8200, -4.5);
    this.cut = 1 - Math.exp((-6.2832 * 26) / sampleRate);
    this.up = 1 - Math.exp(-1 / (0.012 * sampleRate));
    this.down = 1 - Math.exp(-1 / (0.19 * sampleRate));
  }

  process(l: Float32Array, r: Float32Array, n: number): void {
    for (let i = 0; i < n; i++) {
      let a = l[i]!;
      let b = r[i]!;
      // Nobody hears anything below 26 Hz, but speakers waste power on it.
      this.dcL += (a - this.dcL) * this.cut;
      this.dcR += (b - this.dcR) * this.cut;
      a = this.air.run(this.high.run(this.low.run(a - this.dcL, 0), 0), 0);
      b = this.air.run(this.high.run(this.low.run(b - this.dcR, 2), 2), 2);
      const loud = a * a + b * b;
      this.level += (loud - this.level) * (loud > this.level ? this.up : this.down);
      // Compressor, about 2:1 above -17 dB.
      const over = this.level / 0.04;
      const gain = (over > 1 ? over ** -0.25 : 1) * 1.25;
      l[i] = a * gain;
      r[i] = b * gain;
    }
  }
}
