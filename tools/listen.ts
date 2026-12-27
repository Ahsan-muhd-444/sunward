/**
 * Renders music and sound effects without a browser and measures them.
 *
 *   npx vitest run --config tools/listen.config.ts        everything, numbers only
 *   SONGS=rime,corona HEAT=0.9 SECONDS=40 WAV=folder      also saves WAV files
 *   SONGS=none                                            only the sound effects
 *
 * The numbers show clipping, loudness differences and how much time the synth needs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';
import { MIX } from '@/audio/sfx/mix';
import { LOOPS, RECIPES, type SfxId } from '@/audio/sfx/recipes';
import { SONGS } from '@/audio/songs';
import { SynthCore } from '@/audio/synth/core';
import type { SongId } from '@/audio/synth/song';

const SR = 44100;
const songs = (process.env.SONGS === 'none' ? [] : (process.env.SONGS?.split(',') ?? Object.keys(SONGS))) as SongId[];
const heat = Number(process.env.HEAT ?? 0.8);
const seconds = Number(process.env.SECONDS ?? 24);
const folder = process.env.WAV;

const wav = (l: Float32Array, r: Float32Array): Buffer => {
  const out = Buffer.alloc(44 + l.length * 4);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + l.length * 4, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(l.length * 4, 40);
  for (let i = 0; i < l.length; i++) {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l[i]!)) * 32767), 44 + i * 4);
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r[i]!)) * 32767), 46 + i * 4);
  }
  return out;
};

const save = (name: string, l: Float32Array, r: Float32Array): void => {
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${name}.wav`), wav(l, r));
};

const db = (v: number): string => (20 * Math.log10(Math.max(1e-6, v))).toFixed(1).padStart(6);

for (const id of songs) {
  test.concurrent(
    id,
    () => {
      const core = new SynthCore(SR);
      core.command({ type: 'heat', value: heat });
      core.command({ type: 'play', song: id, fadeIn: 0, fadeOut: 0, wait: 'now' });
      const n = SR * seconds;
      const l = new Float32Array(n);
      const r = new Float32Array(n);
      const start = performance.now();
      for (let i = 0; i + 128 <= n; i += 128) core.process(l.subarray(i, i + 128), r.subarray(i, i + 128), 128);
      const cost = (performance.now() - start) / 10 / seconds;
      let peak = 0;
      let sum = 0;
      let side = 0;
      for (let i = 0; i < n; i++) {
        const a = l[i]!;
        const b = r[i]!;
        peak = Math.max(peak, Math.abs(a), Math.abs(b));
        sum += a * a + b * b;
        side += ((a - b) / 2) ** 2;
      }
      console.log(
        `${id.padEnd(10)} rms ${db(Math.sqrt(sum / n / 2))} dB  peak ${db(peak)} dB  side ${db(Math.sqrt(side / n))} dB  ${cost.toFixed(1)} % of one core`,
      );
      save(id, l, r);
    },
    120_000,
  );
}

/** Loudest 60 ms, which is close to how loud a short sound feels. */
const punch = (d: Float32Array): number => {
  const size = Math.round(SR * 0.06);
  let best = 0;
  for (let i = 0; i < d.length; i += size / 2) {
    let sum = 0;
    for (let k = i; k < Math.min(d.length, i + size); k++) sum += d[k]! ** 2;
    best = Math.max(best, Math.sqrt(sum / size));
  }
  return best;
};

test('sound effects', () => {
  const all: Float32Array[] = [];
  let total = 0;
  for (const [id, make] of Object.entries(RECIPES) as [SfxId, (sr: number) => Float32Array[]][]) {
    const start = performance.now();
    const versions = make(SR);
    const ms = performance.now() - start;
    total += ms;
    const d = versions[0]!;
    const { gain } = MIX[id];
    console.log(
      `${id.padEnd(15)} x${versions.length}  ${(d.length / SR).toFixed(2)} s  loudness ${db(punch(d))} dB  in the mix ${db(punch(d) * gain)} dB  ${ms.toFixed(0)} ms`,
    );
    all.push(...versions.map((v) => v.map((x) => x * gain)), new Float32Array(SR * 0.2));
  }
  for (const [id, make] of Object.entries(LOOPS)) {
    const d = make(SR);
    // The first and last sample must fit together, or the loop clicks.
    console.log(
      `${id.padEnd(15)} loop ${(d.length / SR).toFixed(2)} s  loudness ${db(punch(d))} dB  step at the seam ${Math.abs(d[0]! - d[d.length - 1]!).toFixed(3)}`,
    );
    all.push(d);
  }
  console.log(`all sound effects: ${total.toFixed(0)} ms`);
  const long = new Float32Array(all.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const a of all) {
    long.set(a, at);
    at += a.length;
  }
  save('sfx', long, long);
}, 60_000);
