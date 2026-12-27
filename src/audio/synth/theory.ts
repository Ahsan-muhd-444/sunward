/** Notes, chords and voice leading. Notes are MIDI numbers: 60 is middle C, 12 is one octave. */

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const pitchClass = (name: string): number => {
  const base = NAMES[name[0]!];
  if (base === undefined) throw new Error(`Unknown note "${name}"`);
  const shift = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0;
  return (base + shift + 12) % 12;
};

/** 'D5' or 'Bb4' to a MIDI number. */
export const note = (name: string): number => {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Unknown note "${name}"`);
  const pc = pitchClass(m[1]!);
  // Cb belongs to the octave below, B# to the one above.
  const wrap = m[1] === 'Cb' ? -1 : m[1] === 'B#' ? 1 : 0;
  return pc + (Number(m[2]) + 1 + wrap) * 12;
};

export const frequency = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Intervals above the root. */
const QUALITIES: Record<string, readonly number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  5: [0, 7],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  9: [0, 4, 7, 10, 14],
  m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  dim: [0, 3, 6],
};

export interface Chord {
  name: string;
  root: number;
  bass: number;
  /** Pitch classes 0..11, starting with the root. */
  tones: readonly number[];
}

/** 'Dm9', 'Bbmaj7' or 'F/A'. */
export const chord = (name: string): Chord => {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(name);
  const quality = m && QUALITIES[m[2]!];
  if (!m || !quality) throw new Error(`Unknown chord "${name}"`);
  const root = pitchClass(m[1]!);
  return {
    name,
    root,
    bass: m[3] ? pitchClass(m[3]) : root,
    tones: quality.map((i) => (root + i) % 12),
  };
};

/** The chord tone with this index, counted upwards from the first one at or above `low`. */
export const chordNote = (c: Chord, index: number, low: number): number => {
  const start = low + ((((c.tones[0]! - low) % 12) + 12) % 12);
  const steps = [...new Set(c.tones.map((t) => (t - c.root + 12) % 12))].sort((a, b) => a - b);
  const n = steps.length;
  const octave = Math.floor(index / n);
  return start + steps[index - octave * n]! + octave * 12;
};

/** The bass note of a chord in the octave that starts at `low`. */
export const bassNote = (c: Chord, low: number): number => low + ((((c.bass - low) % 12) + 12) % 12);

/**
 * Spreads a chord over a few voices close to `centre`, moving every voice as little as possible
 * from the chord before. That is what makes a row of chords sound like one flowing line.
 */
export const voicing = (c: Chord, before: readonly number[] | null, centre: number, size = 4): number[] => {
  const pool: number[] = [];
  for (let n = centre - 10; n <= centre + 12; n++) if (c.tones.includes(((n % 12) + 12) % 12)) pool.push(n);
  // The third and the seventh give a chord its colour, the root is already in the bass.
  const wanted = new Set(c.tones.slice(0, Math.max(3, size)));
  let best: number[] = pool.slice(0, size);
  let bestCost = Infinity;
  const pick = (from: number, chosen: number[]): void => {
    if (chosen.length === size) {
      const have = new Set(chosen.map((n) => n % 12));
      let cost = 0;
      for (const t of wanted) if (!have.has(t)) cost += t === c.root ? 3 : 9;
      for (let i = 1; i < size; i++) {
        const gap = chosen[i]! - chosen[i - 1]!;
        if (gap < 3) cost += (3 - gap) * 2.5;
        if (gap > 9) cost += gap - 9;
      }
      if (before) for (let i = 0; i < size; i++) cost += Math.abs(chosen[i]! - (before[i] ?? centre));
      else cost += Math.abs(chosen.reduce((a, b) => a + b, 0) / size - centre) * 1.5;
      if (cost < bestCost) {
        bestCost = cost;
        best = [...chosen];
      }
      return;
    }
    for (let i = from; i < pool.length; i++) {
      chosen.push(pool[i]!);
      pick(i + 1, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return best;
};

export interface MelodyNote {
  /** Position in sixteenths from the start of the melody. */
  step: number;
  length: number;
  midi: number;
}

/** Reads 'D5:6 A5:6 G5:4 | A5:12 -:4'. The number is the length in sixteenths, '-' is a rest. */
export const melody = (text: string): { notes: MelodyNote[]; bars: number } => {
  const bars = text.split('|').map((b) => b.trim());
  const notes: MelodyNote[] = [];
  bars.forEach((bar, i) => {
    let step = i * 16;
    for (const token of bar.split(/\s+/)) {
      const [name, length] = token.split(':');
      const len = Number(length);
      if (!name || !(len > 0)) throw new Error(`Cannot read "${token}" in bar ${i + 1}`);
      if (name !== '-') notes.push({ step, length: len, midi: note(name) });
      step += len;
    }
    if (step !== (i + 1) * 16) throw new Error(`Bar ${i + 1} has ${step - i * 16} sixteenths instead of 16: ${bar}`);
  });
  return { notes, bars: bars.length };
};
