import { describe, expect, it } from 'vitest';
import { SONGS } from '@/audio/songs';
import { compile } from '@/audio/synth/song';
import { hear, IDS, play } from './listen';

describe.each(IDS)('song %s', (id) => {
  it('is written down without mistakes', () => {
    const score = compile(SONGS[id]);
    expect(score.steps % 16).toBe(0);
    expect(score.chords[0]).not.toBeNull();
    // Long enough that it does not get on your nerves.
    const seconds = (score.steps / 4) * (60 / SONGS[id].bpm);
    if (SONGS[id].loop) expect(seconds).toBeGreaterThan(45);
    else expect(seconds).toBeLessThan(25);
    for (const step of score.notes) {
      for (const n of step) {
        expect(n.midi).toBeGreaterThanOrEqual(24);
        expect(n.midi).toBeLessThanOrEqual(108);
        expect(n.length).toBeGreaterThan(0);
      }
    }
  });

  it('sounds: loud enough, never too loud, no broken samples', () => {
    const { peak, loud, broken } = hear(play(id), 9);
    expect(broken).toBe(0);
    expect(peak).toBeLessThan(0.985);
    expect(peak).toBeGreaterThan(0.12);
    expect(loud).toBeGreaterThan(0.015);
  });
});
