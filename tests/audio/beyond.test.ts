import { describe, expect, it } from 'vitest';
import { SONGS } from '@/audio/songs';
import { compile, type SongId } from '@/audio/synth/song';
import { melody, type MelodyNote } from '@/audio/synth/theory';

/** The songs of chapter two tell a story with their notes. These tests hold on to it. */

const line = (song: SongId, section: number, track: 'lead' | 'bell'): MelodyNote[] =>
  melody(SONGS[song].sections[section]![track]!).notes;

const PING = 84;

describe('chapter two', () => {
  it.each(['beacon', 'pharos'] as const)('%s: the ping falls on every beat and fits every chord', (id) => {
    const score = compile(SONGS[id]);
    score.notes.forEach((notes, step) => {
      const pings = notes.filter((n) => n.track === 'bell').map((n) => n.midi);
      expect(pings).toEqual(step % 4 === 0 ? [PING] : []);
    });
    // A note half a step below the ping would make it sound wrong.
    for (const c of score.chords) if (c) expect(c.tones, c.name).not.toContain((PING - 1) % 12);
  });

  it('wake: the old melody a third lower, and one note is brighter', () => {
    const old = line('rime', 2, 'lead').map((n) => ({ ...n, midi: n.midi - 3 }));
    const now = line('wake', 2, 'lead');
    expect(now.map((n) => [n.step, n.length])).toEqual(old.map((n) => [n.step, n.length]));
    expect(now.map((n, i) => n.midi - old[i]!.midi).filter((d) => d !== 0)).toEqual([1]);
  });

  it('horizon: the melody of the first flight comes back in its own key', () => {
    expect(line('horizon', 4, 'bell')).toEqual(line('rime', 2, 'lead'));
  });

  it('glass: no drum plays before the fight gets hot', () => {
    const { faders, sections } = SONGS.glass;
    const drums = new Set(sections.flatMap((s) => Object.keys(s.drums ?? {}))) as Set<keyof NonNullable<typeof faders>>;
    expect(drums.size).toBeGreaterThan(4);
    for (const d of drums) expect(faders![d]!.from, d).toBeGreaterThan(0.4);
  });

  it('echo: the copy plays the same line half a bar later', () => {
    const bars = 8 * 16;
    const late = line('echo', 1, 'lead')
      .map((n) => ({ ...n, step: n.step + 8 }))
      .filter((n) => n.step < bars);
    expect(line('echo', 1, 'bell')).toEqual(late);
  });

  it('echo: then both fly at once, and one is the mirror image of the other', () => {
    // Steps of the scale of C sharp minor, counted from C#5.
    const scale = [0, 2, 3, 5, 7, 8, 10];
    const degree = (midi: number): number => {
      const up = midi - 73;
      const octave = Math.floor(up / 12);
      return scale.indexOf(up - octave * 12) + octave * 7;
    };
    const you = line('echo', 2, 'lead');
    const copy = line('echo', 2, 'bell');
    expect(copy.map((n) => [n.step, n.length])).toEqual(you.map((n) => [n.step, n.length]));
    // What goes up on one side goes down on the other by the same number of steps.
    for (const [i, n] of you.entries()) expect(degree(n.midi) + degree(copy[i]!.midi)).toBe(4);
  });

  it('nyx: bends the melody, and in the end it comes through in major', () => {
    const first = line('nyx', 1, 'lead')
      .slice(0, 4)
      .map((n) => n.midi);
    // A fifth up and back, but only half a step: the old melody goes back a whole one.
    expect(first).toEqual([74, 81, 80, 81]);
    const light = (id: SongId, section: number) => line(id, section, 'lead').filter((n) => n.step < 7 * 16);
    expect(light('nyx', 4)).toEqual(light('ending', 2));
  });

  it('no two songs of the game run at the same speed', () => {
    const speeds = Object.values(SONGS).map((s) => s.bpm);
    expect(new Set(speeds).size).toBe(speeds.length);
  });
});
