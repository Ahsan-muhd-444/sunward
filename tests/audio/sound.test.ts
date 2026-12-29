import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SONGS } from '@/audio/songs';
import { Sound, type SoundScene } from '@/audio/sound';
import { RECIPES } from '@/audio/sfx/recipes';
import { SUNS } from '@/content/powers';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { WEAPON_ORDER } from '@/content/weapons';
import { Bot } from '@/sim/bot';
import type { SimEvent } from '@/sim/events';
import type { World } from '@/sim/world';
import { emptyRun, makeRun, steps } from '../helpers';

interface Played {
  id: string;
  pan?: number;
  gain?: number;
  rate?: number;
  delay?: number;
}
/** Writes down what would be heard. */
const tape = vi.hoisted(() => ({
  music: [] as string[],
  stops: 0,
  sounds: [] as Played[],
  heat: [] as number[],
  loops: {} as Record<string, number>,
  muffled: 1,
}));

vi.mock('@/audio/player', async () => {
  const { chord } = await import('@/audio/synth/theory');
  return {
    AudioPlayer: class {
      harmony = chord('Dm');
      play = (id: string, o: object = {}): number => tape.sounds.push({ id, ...o });
      music = (song: string): number => tape.music.push(song);
      stopMusic = (): number => tape.stops++;
      setHeat = (h: number): number => tape.heat.push(h);
      loop = (id: string, gain: number): number => (tape.loops[id] = gain);
      duck = (): void => {};
      muffleMusic = (x: number): number => (tape.muffled = x);
      muffleSounds = (): void => {};
    },
  };
});

const PLAY = { paused: false, timeScale: 1 };
let s: Sound;
const run = (w: World | null, seconds: number, state = PLAY): void => {
  for (let t = 0; t < seconds; t += 1 / 30) s.update(w, 1 / 30, state);
};

beforeEach(() => {
  Object.assign(tape, { music: [], stops: 0, sounds: [], heat: [], loops: {}, muffled: 1 });
  s = new Sound();
});

describe('music', () => {
  it('the menus share one song that never starts again', () => {
    for (const scene of ['title', 'map', 'hangar', 'map', 'title'] as SoundScene[]) {
      s.setScene(scene);
      run(null, 0.5);
    }
    expect(tape.music).toEqual(['menu']);
  });

  it('every sector and every boss has a song of its own', () => {
    for (const id of SECTOR_ORDER) {
      s.setScene('flight', id);
      s.handle(
        [
          { t: 'bossWarning', boss: SECTORS[id].boss },
          { t: 'bossStart', boss: SECTORS[id].boss },
        ],
        emptyRun({ sector: id }),
      );
    }
    expect(new Set(tape.music).size).toBe(SECTOR_ORDER.length * 2);
    for (const song of tape.music) expect(SONGS).toHaveProperty(song);
  });

  it('a won flight: siren, silence, boss, silence, fanfare, menu', () => {
    const w = emptyRun();
    s.setScene('flight', 'rime');
    s.handle([{ t: 'bossWarning', boss: 'harrow' }], w);
    expect(tape.sounds.at(-1)?.id).toBe('siren');
    expect(tape.stops).toBe(1);
    s.handle([{ t: 'bossStart', boss: 'harrow' }], w);
    s.handle([{ t: 'bossDown', boss: 'harrow', x: 0, z: 0, score: 1 }], w);
    expect(tape.stops).toBe(2);
    s.handle([{ t: 'bossGone', boss: 'harrow', x: 0, z: 0 }], w);
    run(w, 1);
    expect(tape.music).toEqual(['rime', 'harrow']);
    run(w, 1);
    expect(tape.music).toEqual(['rime', 'harrow', 'victory']);
    s.handle([{ t: 'sectorClear' }], w);
    // The fanfare plays on over the result screen.
    s.setScene('results');
    run(null, 6.5);
    expect(tape.music.at(-1)).toBe('victory');
    run(null, 2);
    expect(tape.music.at(-1)).toBe('menu');
  });

  it('a lost flight: a sad song, and a new flight cuts it off', () => {
    const w = emptyRun();
    s.setScene('flight', 'cinder');
    s.handle([{ t: 'gameOver' }], w);
    s.setScene('results');
    run(null, 5);
    expect(tape.music).toEqual(['cinder', 'defeat']);
    s.setScene('flight', 'cinder');
    run(w, 20);
    expect(tape.music).toEqual(['cinder', 'defeat', 'cinder']);
  });

  it('in Endless the sector song comes back after a boss, and travels', () => {
    const w = emptyRun({ mode: 'endless' });
    s.setScene('flight', 'rime');
    s.handle(
      [
        { t: 'bossStart', boss: 'harrow' },
        { t: 'bossGone', boss: 'harrow', x: 0, z: 0 },
      ],
      w,
    );
    run(w, 3);
    expect(tape.music).toEqual(['rime', 'harrow', 'rime']);
    s.travel('tempest');
    expect(tape.music.at(-1)).toBe('tempest');
  });

  it('nothing moves on while the game is paused, and everything sounds muffled', () => {
    const w = emptyRun();
    s.setScene('flight', 'rime');
    s.handle([{ t: 'bossGone', boss: 'harrow', x: 0, z: 0 }], w);
    run(w, 10, { paused: true, timeScale: 1 });
    expect(tape.music).toEqual(['rime']);
    expect(tape.muffled).toBeLessThan(0.6);
    expect(tape.loops.engine).toBe(0);
    run(w, 2);
    expect(tape.music.at(-1)).toBe('victory');
    expect(tape.muffled).toBe(1);
  });

  it('gets louder with the fight', () => {
    const w = emptyRun();
    s.setScene('flight', 'rime');
    run(w, 6);
    const calm = tape.heat.at(-1)!;
    for (let i = 0; i < 9; i++) w.spawnEnemy('mite', i * 3 - 12, -30);
    w.waveIndex = 9;
    w.waveTotal = 10;
    run(w, 6);
    expect(tape.heat.at(-1)!).toBeGreaterThan(calm + 0.2);
  });
});

describe('sounds', () => {
  it('a whole flight only uses sounds that exist, with sane numbers', () => {
    const w = makeRun({ sector: 'tempest', seed: 4, lives: 50 });
    const bot = new Bot(1);
    s.setScene('flight', 'tempest');
    for (let i = 0; !w.finished && i < 320 * 60; i++) {
      w.step(bot.think(w));
      w.step(bot.think(w));
      s.handle(w.drainEvents(), w);
      s.update(w, 1 / 60, PLAY);
    }
    expect(w.phase).toBe('complete');
    expect(new Set(tape.sounds.map((x) => x.id)).size).toBeGreaterThan(20);
    for (const x of tape.sounds) {
      expect(RECIPES, x.id).toHaveProperty(x.id);
      expect(Math.abs(x.pan ?? 0), x.id).toBeLessThanOrEqual(1);
      expect(x.gain ?? 1, x.id).toBeGreaterThan(0);
      expect(x.gain ?? 1, x.id).toBeLessThan(2);
      expect(x.rate ?? 1, x.id).toBeGreaterThan(0.25);
      expect(x.rate ?? 1, x.id).toBeLessThanOrEqual(4);
    }
    for (const h of tape.heat) expect(h >= 0 && h <= 1).toBe(true);
  });

  /** What one flight event sounds like. */
  const heard = (e: SimEvent): string[] => {
    tape.sounds.length = 0;
    s.handle([e], emptyRun());
    return tape.sounds.map((x) => x.id);
  };

  it('every weapon has a sound of its own', () => {
    s.setScene('flight', 'rime');
    const first = WEAPON_ORDER.filter((id) => id !== 'lance' && id !== 'arc').map(
      (weapon) => heard({ t: 'fire', weapon, level: 3, x: 0, z: 0 })[0],
    );
    first.push(heard({ t: 'arc', points: [0, 0, 4, -9], power: 3 })[0]);
    expect(first).not.toContain(undefined);
    expect(new Set(first).size).toBe(first.length);
    // The lance is a sound that goes on for as long as it burns.
    const w = emptyRun();
    w.player.lance.active = true;
    run(w, 0.2);
    expect(tape.loops.lance).toBeGreaterThan(0);
  });

  it('every power of the Nova key has a sound of its own', () => {
    s.setScene('flight', 'rime');
    const sounds = SUNS.map((sun) => heard({ t: 'nova', sun, x: 0, z: 0 })[0]);
    expect(sounds).not.toContain(undefined);
    expect(new Set(sounds).size).toBe(SUNS.length);
  });

  it.each<[string, SimEvent]>([
    ['the gates that come in', { t: 'gates' }],
    ['a power that is taken', { t: 'power', card: { kind: 'power', id: 'wings', ranks: 1 }, x: 0, z: 0 }],
    ['a weapon that melts', { t: 'power', card: { kind: 'fusion', id: 'pulse' }, x: 0, z: 0 }],
    ['a moon that swallows a shot', { t: 'eaten', x: 0, z: 0 }],
    ['the mirror', { t: 'mirror', x: 0, z: 0, r: 5 }],
    ['the second heart', { t: 'rebirth', x: 0, z: 0 }],
    ['the reflex', { t: 'reflex' }],
    ['somebody new', { t: 'meet', id: 'hornet' }],
    ['a new lesson', { t: 'lesson', id: 'dash' }],
    ['a lesson that is done', { t: 'lessonDone', id: 'dash', alone: true }],
    ['a checkpoint', { t: 'checkpoint', stage: 2 }],
    ['the Nova that saves the ship', { t: 'lifeline', x: 0, z: 0, left: 1 }],
  ])('one hears %s', (_name, e) => {
    s.setScene('flight', 'rime');
    expect(heard(e).length).toBeGreaterThan(0);
  });

  it('a lesson that nobody solved ends without applause', () => {
    s.setScene('flight', 'rime');
    expect(heard({ t: 'lessonDone', id: 'dash', alone: false })).toEqual([]);
  });

  it('the walls of glass are heard when they come up, and every shot that comes back from them', () => {
    const w = emptyRun({ sector: 'glass' });
    s.setScene('flight', 'glass');
    tape.sounds.length = 0;
    s.handle([{ t: 'glassUp' }], w);
    s.handle([{ t: 'glassHit', x: -20, z: -10 }], w);
    expect(tape.sounds.map((x) => x.id)).toEqual(['glassUp', 'clink']);
    for (const { id } of tape.sounds) expect(RECIPES).toHaveProperty(id);
    // It comes from the side of the wall.
    expect(tape.sounds[1]!.pan).toBeLessThan(-0.5);
  });

  it('salvage climbs up a melody and starts again after a break', () => {
    const w = emptyRun();
    s.setScene('flight', 'rime');
    const collect = (): number => {
      s.handle([{ t: 'pickup', kind: 'salvage', x: 0, z: 0, value: 1, weapon: 'pulse' }], w);
      return tape.sounds.at(-1)!.rate!;
    };
    const rates = [collect(), collect(), collect(), collect()];
    for (let i = 1; i < rates.length; i++) expect(rates[i]!).toBeGreaterThan(rates[i - 1]!);
    // A big heap never gets shrill: the melody turns around and comes back.
    const heap = Array.from({ length: 40 }, collect);
    expect(Math.max(...heap)).toBeLessThan(3.6);
    expect(new Set(heap).size).toBeGreaterThan(5);
    for (let i = 1; i < heap.length; i++) expect(heap[i]).not.toBe(heap[i - 1]);
    run(w, 1.2);
    expect(collect()).toBe(rates[0]);
  });

  it('the alarm rings while the hull is low, and stops with it', () => {
    const w = emptyRun();
    s.setScene('flight', 'rime');
    w.player.hull = 10;
    run(w, 3);
    const alarms = (): number => tape.sounds.filter((x) => x.id === 'alarm').length;
    expect(alarms()).toBeGreaterThanOrEqual(2);
    expect(alarms()).toBeLessThanOrEqual(4);
    w.player.hull = 90;
    const before = alarms();
    run(w, 3);
    expect(alarms()).toBe(before);
  });

  it('the flight behind the title is silent', () => {
    const w = makeRun({ mode: 'demo' });
    const bot = new Bot(1);
    s.setScene('title');
    const before = tape.sounds.length;
    const events: SimEvent[] = steps(w, 40, () => bot.think(w));
    expect(events.length).toBeGreaterThan(50);
    s.handle(events, w);
    run(w, 1);
    expect(tape.sounds.length).toBe(before);
    expect(tape.loops).toEqual({ engine: 0, lance: 0 });
  });
});
