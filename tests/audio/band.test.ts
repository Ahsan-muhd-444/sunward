import { describe, expect, it } from 'vitest';
import { SONGS } from '@/audio/songs';
import { SynthCore } from '@/audio/synth/core';
import { hear, IDS, play, RATE } from './listen';

describe('the band', () => {
  it('plays exactly the same every time', () => {
    const a = hear(play('rime'), 3).data;
    const b = hear(play('rime'), 3).data;
    expect(a).toEqual(b);
  });

  it('gets fuller when the fight gets wilder', () => {
    const calm = hear(play('tempest', 0.1), 8).loud;
    const wild = hear(play('tempest', 1), 8).loud;
    expect(wild).toBeGreaterThan(calm * 1.5);
  });

  it('starts the ending softly and gets louder with the light', () => {
    const core = play('ending', 0.85);
    const bar = (60 / SONGS.ending.bpm) * 4;
    // The very first bar still has no echo, so it does not count.
    hear(core, bar);
    const [quiet, light, all] = [3, 8, 8].map((bars) => hear(core, bars * bar).loud) as [number, number, number];
    expect(light).toBeGreaterThan(quiet * 1.25);
    expect(all).toBeGreaterThan(light * 1.15);
  });

  it('is silent after a stop', () => {
    const core = play('rime');
    hear(core, 1);
    core.command({ type: 'stop', fade: 0.4 });
    expect(core.playing).toBeNull();
    hear(core, 9);
    expect(hear(core, 0.5).peak).toBeLessThan(0.002);
  });

  it('a change of song waits for the next bar', () => {
    const core = play('rime');
    hear(core, 0.7);
    core.command({ type: 'play', song: 'tempest', fadeIn: 0.1, fadeOut: 0.5, wait: 'bar' });
    expect(core.playing).toBe('rime');
    const bar = 240 / SONGS.rime.bpm;
    hear(core, bar - 0.7 - 0.05);
    expect(core.playing).toBe('rime');
    hear(core, 0.1);
    expect(core.playing).toBe('tempest');
  });

  it('the fanfare ends by itself', () => {
    const core = play('victory');
    hear(core, 12);
    expect(core.playing).toBe('victory');
    hear(core, 8);
    expect(core.playing).toBeNull();
  });

  it('says which chord it plays, so the sounds of the game can join in', () => {
    const core = new SynthCore(RATE);
    const chords: string[] = [];
    core.onChord = (c) => chords.push(c.name);
    core.command({ type: 'play', song: 'menu', fadeIn: 0, fadeOut: 0, wait: 'now' });
    hear(core, (240 / SONGS.menu.bpm) * 3.5);
    expect(chords).toEqual(['Dm9', 'Bbmaj7', 'Fadd9', 'C']);
  });

  it('many quick changes do not break it', () => {
    const core = play('rime');
    for (let i = 0; i < 30; i++) {
      core.command({
        type: 'play',
        song: IDS[i % IDS.length]!,
        fadeIn: 0.05,
        fadeOut: 0.05,
        wait: i % 3 ? 'now' : 'bar',
      });
      const { peak, broken } = hear(core, 0.12);
      expect(broken).toBe(0);
      expect(peak).toBeLessThan(1);
    }
  });
});
