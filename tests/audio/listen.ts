import { SONGS } from '@/audio/songs';
import { SynthCore } from '@/audio/synth/core';
import type { SongId } from '@/audio/synth/song';

export const IDS = Object.keys(SONGS) as SongId[];
export const RATE = 44100;

/** Lets the synthesizer play for a while and measures what comes out. */
export const hear = (
  core: SynthCore,
  seconds: number,
): { peak: number; loud: number; broken: number; data: Float32Array } => {
  const n = Math.round(seconds * RATE);
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  core.process(l, r, n);
  let peak = 0;
  let sum = 0;
  let broken = 0;
  for (let i = 0; i < n; i++) {
    const a = l[i]!;
    const b = r[i]!;
    if (!Number.isFinite(a + b)) broken++;
    peak = Math.max(peak, Math.abs(a), Math.abs(b));
    sum += a * a + b * b;
  }
  return { peak, loud: Math.sqrt(sum / (2 * n)), broken, data: l };
};

/** A synthesizer that has just started a song. */
export const play = (song: SongId, heat = 1): SynthCore => {
  const core = new SynthCore(RATE);
  core.command({ type: 'heat', value: heat });
  core.command({ type: 'play', song, fadeIn: 0, fadeOut: 0, wait: 'now' });
  return core;
};
