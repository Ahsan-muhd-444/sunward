import { describe, expect, it } from 'vitest';
import { ENDING, FAREWELL, LAMP_ENDING, SECOND_ENDING, type EndingPart } from '@/content/story';
import { ending, EndingScene, FILMS, filmAfter, filmToWatch, type FilmId } from '@/game/ending';
import { SECTOR_ORDER } from '@/content/sectors';
import { BREAK_TIME } from '@/render/gameView';
import { OUTRO_TIME } from '@/sim/config';
import type { SectorId } from '@/sim/types';

const IDS: readonly FilmId[] = ['sun', 'stars'];
const FRAME = 1 / 30;
/** One bar of the song at 88 beats per minute, in seconds. */
const BAR = (60 / 88) * 4;
/** The light behind the last level grows from the end of the boss to the end of the flight, a good second more than the way out. */
const FLIGHT_ENDS = (OUTRO_TIME + 1.2) / BREAK_TIME;

interface Moment {
  t: number;
  place: SectorId;
  line: string;
  credits: boolean;
  sunFree: number;
  starlight: number;
  broken: boolean;
}

/** Watches a film to the end and writes down every moment of it. */
const watch = (film: FilmId): { moments: Moment[]; sounds: Set<string>; cuts: number; scene: EndingScene } => {
  const sounds = new Set<string>();
  let cuts = 0;
  let place: SectorId | null = null;
  const scene = new EndingScene(film, 'kestrel', 'pulse', {
    cut: (change) => {
      cuts++;
      change();
    },
    place: (sector) => (place = sector),
    play: (id) => sounds.add(id),
    aspect: () => 16 / 9,
  });
  const moments: Moment[] = [];
  for (let t = 0; t < 22 * BAR; t += FRAME) {
    scene.frame(FRAME);
    const { pos, look, fov, roll } = scene.pose;
    const { x, y, z, thrust } = scene.world.player;
    const { sunFree, starlight, daylight } = scene;
    moments.push({
      t,
      place: place ?? scene.sector,
      ...ending.get(),
      sunFree,
      starlight,
      broken: ![...pos, ...look, fov, roll, x, y, z, thrust, sunFree, starlight, daylight].every(Number.isFinite),
    });
  }
  return { moments, sounds, cuts, scene };
};
const first = <T>(list: readonly T[]): T[] => list.filter((x, i) => x !== list[i - 1]);

describe('the two films', () => {
  it('last equally long, and every cut is on the beat of the song', () => {
    const length = (film: FilmId): number => FILMS[film].reduce((sum, p) => sum + p.bars, 0);
    expect(FILMS).toEqual({ sun: ENDING, stars: SECOND_ENDING, lamp: LAMP_ENDING });
    expect(length('stars')).toBe(length('sun'));
    for (const film of IDS) for (const p of FILMS[film]) expect((p.bars * 2) % 1, p.id).toBe(0);
    const ids = IDS.flatMap((film) => FILMS[film].map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('say clean sentences that one can read in time', () => {
    for (const { text, bars, id } of IDS.flatMap((film) => FILMS[film])) {
      expect(text, id).toMatch(/^[A-Z].*[.?!]$/);
      expect(text, id).not.toMatch(/ {2}|\u2014/);
      // Fourteen letters in a second are comfortable. The last picture is much longer than its text.
      expect(text.length / 14, id).toBeLessThan(Math.min(bars, 4) * BAR);
    }
  });

  it('the second one follows the last level, the first one the shell around the sun', () => {
    expect(filmAfter('corona', {})).toBe('sun');
    expect(filmAfter('horizon', {})).toBe('stars');
  });

  it.each(IDS)('%s shows every text once and in order, then the names', (film) => {
    const { moments, scene } = watch(film);
    const lines = first(moments.map((m) => m.line)).filter(Boolean);
    expect(lines).toEqual(FILMS[film].map((p) => p.text));
    expect(first(moments.map((m) => m.credits))).toEqual([false, true]);
    // The names do not come before the last text is gone.
    for (const m of moments) if (m.credits) expect(m.line).toBe('');
    expect(moments.filter((m) => m.broken)).toEqual([]);
    expect(ending.get().film).toBe(film);
    scene.leave();
    expect(ending.get()).toMatchObject({ line: '', credits: false });
  });

  it('the first one shows how the shell falls apart, and the light that comes home', () => {
    const { moments } = watch('sun');
    expect(first(moments.map((m) => m.place))).toEqual(['corona', 'rime', 'tempest', 'foundry', 'rime', 'corona']);
    expect(moments[0]!.sunFree).toBeLessThan(0.4);
    expect(moments.at(-1)!.sunFree).toBe(1);
    for (const m of moments) expect(m.starlight).toBe(1);
  });

  it('the second one begins with the last star that goes out and ends with all of them', () => {
    const { moments, cuts } = watch('stars');
    const [fall, light] = FILMS.stars as [EndingPart, EndingPart];
    expect(first(moments.map((m) => m.place))).toEqual(['horizon', 'beacon', 'glass', 'nest', 'rime']);
    const stars = moments.map((m) => m.starlight);
    const dark = stars.findIndex((s) => s < 0.02);
    // The flight ends when the first light comes out of the hole, and the film goes on from there.
    expect(moments[0]!.sunFree).toBeCloseTo(FLIGHT_ENDS, 1);
    expect(stars[0]).toBeCloseTo(1 + FLIGHT_ENDS, 1);
    expect(dark * FRAME).toBeGreaterThan(2);
    expect(dark * FRAME).toBeLessThan(fall.bars * BAR);
    // The night is over before the first cut, and it never comes back.
    expect(cuts).toBe(FILMS.stars.length - 2);
    const end = Math.floor(((fall.bars + light.bars) * BAR) / FRAME) - 1;
    const dawn = stars.findIndex((s, i) => i > dark && s > 0.3);
    expect(dawn).toBeLessThan(end);
    expect(Math.min(...stars.slice(dawn))).toBeGreaterThan(0.25);
    expect(stars.at(-1)).toBe(2);
    // Then the hole takes even this light back, and it gives nothing away until the night is over.
    const free = moments.map((m) => m.sunFree);
    for (let i = 1; i <= dark; i++) expect(free[i]).toBeLessThanOrEqual(free[i - 1]!);
    expect(free[dark]).toBeLessThan(0.02);
    expect(free[end]).toBeGreaterThan(0.6);
  });

  it('are not silent', () => {
    expect(watch('sun').sounds.size).toBeGreaterThan(2);
    expect(watch('stars').sounds.size).toBeGreaterThan(2);
  });
});

describe('the last words', () => {
  it('say after the first film that there is more to come, and only there', () => {
    expect(FAREWELL.sun.next).toMatch(/^[A-Z].*\.$/);
    expect(FAREWELL.stars.next).toBeNull();
    for (const film of IDS) expect(FAREWELL[film].thanks).toMatch(/^[A-Z].*Thank you for flying\.$/);
  });
});

describe('a film that was earned', () => {
  const watchable = (o: { finished: boolean; starsBack: boolean; choices: {} }): [SectorId, FilmId][] =>
    SECTOR_ORDER.flatMap((id) => {
      const film = filmToWatch(o, id);
      return film ? [[id, film] as [SectorId, FilmId]] : [];
    });

  it('can be watched again on the star chart, at the place where it began', () => {
    expect(watchable({ finished: false, starsBack: false, choices: {} })).toEqual([]);
    expect(watchable({ finished: true, starsBack: false, choices: {} })).toEqual([['corona', 'sun']]);
    expect(watchable({ finished: true, starsBack: true, choices: {} })).toEqual([
      ['corona', 'sun'],
      ['horizon', 'stars'],
    ]);
  });
});
