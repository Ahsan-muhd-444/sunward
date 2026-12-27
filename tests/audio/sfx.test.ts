import { describe, expect, it } from 'vitest';
import { MIX } from '@/audio/sfx/mix';
import { LOOPS, RECIPES, type LoopId, type SfxId } from '@/audio/sfx/recipes';

const RATE = 44100;
const IDS = Object.keys(RECIPES) as SfxId[];
const peakOf = (d: Float32Array): number => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('sounds', () => {
  it.each(IDS)('%s is clean: audible, not too loud, without a click at the start or end', (id) => {
    const versions = (RECIPES[id] as (sr: number) => Float32Array[])(RATE);
    expect(versions.length).toBeGreaterThan(0);
    for (const d of versions) {
      expect(d.every(Number.isFinite)).toBe(true);
      const peak = peakOf(d);
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThanOrEqual(1);
      expect(Math.abs(d[0]!)).toBeLessThan(0.12);
      expect(peakOf(d.slice(-60))).toBeLessThan(0.03);
      expect(d.length / RATE).toBeLessThan(6);
    }
  });

  it('every sound has its place in the mix', () => {
    expect(Object.keys(MIX).sort()).toEqual([...IDS].sort());
    for (const m of Object.values(MIX)) {
      expect(m.gain).toBeGreaterThan(0);
      expect(m.gain).toBeLessThan(1);
      expect(m.max).toBeGreaterThan(0);
    }
    // What the player does all the time is quieter than what is dangerous.
    expect(MIX.pulse.gain).toBeLessThan(MIX.hullHit.gain / 3);
  });

  it.each(Object.keys(LOOPS) as LoopId[])('%s runs in a circle without a click', (id) => {
    const d = LOOPS[id](RATE);
    let step = 0;
    for (let i = 1; i < d.length; i++) step = Math.max(step, Math.abs(d[i]! - d[i - 1]!));
    expect(Math.abs(d[0]! - d[d.length - 1]!)).toBeLessThanOrEqual(step);
    // The volume must not change at the seam either.
    const loud = (from: number): number => Math.sqrt(d.slice(from, from + 4410).reduce((s, v) => s + v * v, 0) / 4410);
    const middle = loud(Math.floor(d.length / 2));
    expect(loud(0) / middle).toBeGreaterThan(0.6);
    expect(loud(0) / middle).toBeLessThan(1.6);
    expect(loud(d.length - 4410) / middle).toBeGreaterThan(0.6);
  });
});
