import { describe, expect, it } from 'vitest';
import { bassNote, chord, chordNote, frequency, melody, note, voicing } from '@/audio/synth/theory';

describe('notes', () => {
  it('have the right numbers and frequencies', () => {
    expect(['C4', 'A4', 'Bb3', 'F#5', 'Cb4', 'B#3'].map(note)).toEqual([60, 69, 58, 78, 59, 60]);
    expect(frequency(69)).toBe(440);
    expect(frequency(81)).toBeCloseTo(880);
    expect(frequency(60)).toBeCloseTo(261.63, 2);
  });

  it('mistakes are reported', () => {
    expect(() => note('H4')).toThrow('Unknown note "H4"');
    expect(() => chord('Dmaj13')).toThrow('Unknown chord "Dmaj13"');
  });
});

describe('chords', () => {
  it('know their tones and their bass', () => {
    expect(chord('Dm9')).toMatchObject({ root: 2, bass: 2, tones: [2, 5, 9, 0, 4] });
    expect(chord('F/A')).toMatchObject({ root: 5, bass: 9, tones: [5, 9, 0] });
  });

  it('chord notes only go up and always belong to the chord', () => {
    for (const name of ['Dm', 'Bbmaj7', 'C7', 'Gm9', 'Asus4', 'Edim']) {
      const c = chord(name);
      let last = 0;
      for (let i = 0; i < 12; i++) {
        const n = chordNote(c, i, 60);
        expect(n).toBeGreaterThan(last);
        expect(c.tones).toContain(n % 12);
        last = n;
      }
      expect(bassNote(c, 36)).toBeGreaterThanOrEqual(36);
      expect(bassNote(c, 36)).toBeLessThan(48);
      expect(bassNote(c, 36) % 12).toBe(c.bass);
    }
  });

  it('a row of chords flows: no voice ever jumps far', () => {
    let before: number[] | null = null;
    for (const name of ['Dm9', 'Bbmaj7', 'Fadd9', 'C', 'Gm9', 'Am7', 'Dm', 'E', 'A']) {
      const c = chord(name);
      const v = voicing(c, before, 62);
      expect(v).toHaveLength(4);
      expect(v).toEqual([...v].sort((a, b) => a - b));
      for (const n of v) expect(c.tones).toContain(n % 12);
      if (before) v.forEach((n, i) => expect(Math.abs(n - before![i]!)).toBeLessThanOrEqual(5));
      before = v;
    }
  });
});

describe('melodies', () => {
  it('are read bar by bar', () => {
    const m = melody('D5:6 A5:10 | -:8 G5:8');
    expect(m.bars).toBe(2);
    expect(m.notes).toEqual([
      { step: 0, length: 6, midi: 74 },
      { step: 6, length: 10, midi: 81 },
      { step: 24, length: 8, midi: 79 },
    ]);
  });

  it('a bar that is too long or too short is found', () => {
    expect(() => melody('D5:6 A5:6')).toThrow('Bar 1 has 12 sixteenths instead of 16');
    expect(() => melody('D5:16 | D5')).toThrow('Cannot read "D5" in bar 2');
  });
});
