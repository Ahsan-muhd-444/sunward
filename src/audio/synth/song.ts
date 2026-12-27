import { bassNote, chord, chordNote, melody, voicing, type Chord } from './theory';
import type { DrumId } from './drums';
import type { Patch } from './voice';

export type SongId =
  | 'menu'
  | 'rime'
  | 'tempest'
  | 'foundry'
  | 'cinder'
  | 'corona'
  | 'harrow'
  | 'leviathan'
  | 'anvil'
  | 'twins'
  | 'eclipse'
  | 'wake'
  | 'beacon'
  | 'nest'
  | 'glass'
  | 'horizon'
  | 'loom'
  | 'pharos'
  | 'matriarch'
  | 'echo'
  | 'nyx'
  | 'victory'
  | 'defeat'
  | 'ending';

export type TrackId = 'pad' | 'bass' | 'arp' | 'lead' | 'stab' | 'bell';

/** When a part of the band joins in: silent below `from`, at full level from `to` on. */
export interface Fader {
  from: number;
  to: number;
}

export interface Section {
  /** One entry per bar, 'Dm9 | Bbmaj7'. Two chords in one bar share it: 'Dm C'. */
  chords: string;
  /**
   * Sixteen steps per bar. One text per bar, repeated until the section is full.
   * Bass: r root, o octave, f fifth, s seventh, t third, b half a step up, l low octave, '-' hold, '.' rest.
   * Capital letters are accents.
   */
  bass?: readonly string[];
  /** Digits are chord tones counted upwards (a = 10, b = 11). */
  arp?: readonly string[];
  /** Same digits as the arp, but all notes of the chord above it are played at once. */
  stab?: readonly string[];
  /** x plays the whole chord again. Without it the pad holds every chord. */
  pad?: readonly string[];
  lead?: string;
  bell?: string;
  /** x normal, X accent, o quiet. */
  drums?: Partial<Record<DrumId, readonly string[]>>;
  /** How hard the band plays, 0..1. A soft part makes the next one shine. */
  force?: number;
  /** Builds up tension in the last bar. */
  rise?: boolean;
  /** A crash cymbal on the first beat. */
  crash?: boolean;
}

export interface Song {
  id: SongId;
  bpm: number;
  /** 0..0.3, delays every second sixteenth. */
  swing?: number;
  loop: boolean;
  /** Balances the loudness between songs. */
  gain?: number;
  patches: Partial<Record<TrackId, Patch>>;
  /** Lowest note of the bass, the arpeggio, the stabs, and the middle of the pad. */
  low?: { bass?: number; arp?: number; stab?: number; pad?: number };
  faders?: Partial<Record<TrackId | DrumId, Fader>>;
  levels?: Partial<Record<DrumId, number>>;
  sections: readonly Section[];
  /** Order in which the sections are played, by index. */
  order?: readonly number[];
}

export interface NoteEvent {
  track: TrackId;
  midi: number;
  /** Sixteenths. */
  length: number;
  velocity: number;
}

export interface DrumEvent {
  id: DrumId;
  velocity: number;
}

/** A song turned into a list of what happens on every sixteenth. */
export interface Score {
  song: Song;
  steps: number;
  notes: NoteEvent[][];
  drums: DrumEvent[][];
  /** Set on the steps where the harmony changes. */
  chords: (Chord | null)[];
}

const HIT: Record<string, number> = { X: 1, x: 0.78, o: 0.4 };

/** The highest key of a piano. */
const TOP_NOTE = 108;

/** Checks and unfolds a song. Mistakes in a pattern stop here with a clear message. */
export const compile = (song: Song): Score => {
  const notes: NoteEvent[][] = [];
  const drums: DrumEvent[][] = [];
  const chords: (Chord | null)[] = [];
  const low = { bass: 36, arp: 60, stab: 55, pad: 62, ...song.low };
  let before: number[] | null = null;
  const order = song.order ?? song.sections.map((_, i) => i);
  const fail = (index: number, text: string): never => {
    throw new Error(`${song.id}, section ${index + 1}: ${text}`);
  };

  for (const index of order) {
    const s = song.sections[index] ?? fail(index, 'does not exist');
    const bars = s.chords.split('|').map((b) => b.trim().split(/\s+/).map(chord));
    const total = bars.length * 16;
    const base = notes.length;
    const force = s.force ?? 1;
    for (let i = 0; i < total; i++) {
      notes.push([]);
      drums.push([]);
      chords.push(null);
    }
    const chordAt = (step: number): Chord => {
      const bar = bars[Math.floor(step / 16)]!;
      return bar[Math.floor(((step % 16) / 16) * bar.length)]!;
    };
    const add = (track: TrackId, step: number, midi: number, length: number, velocity: number): void => {
      if (!song.patches[track]) fail(index, `has notes for "${track}" but the song has no such instrument`);
      notes[base + step]!.push({ track, midi, length: Math.min(length, total - step), velocity: velocity * force });
    };
    /** Walks through a pattern. Calls `play` with the length of each note. */
    const read = (
      name: string,
      pattern: readonly string[],
      play: (step: number, char: string, length: number) => void,
    ): void => {
      const row = Array.from({ length: bars.length }, (_, b) => pattern[b % pattern.length]!);
      row.forEach((bar, b) => {
        if (bar.length !== 16) fail(index, `${name} bar ${b + 1} has ${bar.length} steps: "${bar}"`);
      });
      const line = row.join('');
      for (let i = 0; i < line.length; i++) {
        const char = line[i]!;
        if (char === '.' || char === '-') continue;
        let length = 1;
        while (line[i + length] === '-') length++;
        play(i, char, length);
      }
    };

    // Harmony and pads
    let step = 0;
    for (const bar of bars) {
      for (const c of bar) {
        chords[base + step] = c;
        const length = 16 / bar.length;
        if (song.patches.pad) {
          const voices = voicing(c, before, low.pad);
          before = voices;
          if (!s.pad) for (const v of voices) add('pad', step, v, length, 0.8);
          else {
            const pattern = s.pad[Math.floor(step / 16) % s.pad.length]!;
            if (pattern.length !== 16) fail(index, `pad has ${pattern.length} steps: "${pattern}"`);
            for (let i = 0; i < length; i++) {
              const at = (step % 16) + i;
              const hit = HIT[pattern[at]!];
              if (hit === undefined) continue;
              let hold = 1;
              while (at + hold < 16 && i + hold < length && pattern[at + hold] === '-') hold++;
              for (const v of voices) add('pad', step + i, v, hold, hit);
            }
          }
        }
        step += length;
      }
    }

    if (s.bass) {
      read('bass', s.bass, (at, char, length) => {
        const c = chordAt(at);
        const root = bassNote(c, low.bass);
        const seventh = c.tones.length > 3 ? (c.tones[3]! - c.root + 12) % 12 : 10;
        const third = (c.tones[1]! - c.root + 12) % 12;
        const shift: Record<string, number> = { r: 0, o: 12, f: 7, s: seventh, t: third, b: 1, l: -12 };
        const move = shift[char.toLowerCase()] ?? fail(index, `bass has an unknown step "${char}"`);
        add('bass', at, root + move, length, char === char.toUpperCase() ? 1 : 0.78);
      });
    }
    if (s.arp) {
      read('arp', s.arp, (at, char, length) => {
        const n = Number.parseInt(char, 16);
        if (Number.isNaN(n)) fail(index, `arp has an unknown step "${char}"`);
        // Anything above the top of a piano only whistles, so it is played an octave lower.
        let midi = chordNote(chordAt(at), n, low.arp);
        while (midi > TOP_NOTE) midi -= 12;
        // Notes on the beat are a little louder.
        add('arp', at, midi, length, at % 4 === 0 ? 0.92 : 0.7);
      });
    }
    if (s.stab) {
      read('stab', s.stab, (at, char, length) => {
        const n = Number.parseInt(char, 16);
        if (Number.isNaN(n)) fail(index, `stab has an unknown step "${char}"`);
        for (let i = 0; i < 3; i++) add('stab', at, chordNote(chordAt(at), n + i, low.stab), length, 0.9);
      });
    }
    for (const track of ['lead', 'bell'] as const) {
      const text = s[track];
      if (!text) continue;
      const m = melody(text);
      if (m.bars !== bars.length) fail(index, `${track} has ${m.bars} bars, the chords have ${bars.length}`);
      for (const x of m.notes) add(track, x.step, x.midi, x.length, x.step % 16 === 0 ? 1 : 0.88);
    }
    for (const [id, pattern] of Object.entries(s.drums ?? {}) as [DrumId, readonly string[]][]) {
      read(id, pattern, (at, char) => {
        const hit = HIT[char] ?? fail(index, `${id} has an unknown step "${char}"`);
        drums[base + at]!.push({ id, velocity: hit * force });
      });
    }
    if (s.crash) drums[base]!.push({ id: 'crash', velocity: 0.8 });
    if (s.rise) drums[base + total - 16]!.push({ id: 'reverse', velocity: 0.7 });
  }
  return { song, steps: notes.length, notes, drums, chords };
};
