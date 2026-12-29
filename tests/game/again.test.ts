import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '@/content/enemies';
import { LESSON_ORDER } from '@/content/lessons';
import { SECTORS } from '@/content/sectors';
import { THREATS } from '@/content/threats';
import { FlightWatcher } from '@/game/achievements';
import { keepCheckpoint, newProfile, readProfile, resumeFor, type Profile } from '@/game/profile';
import { settle } from '@/game/results';
import { configFor, type RunSetup } from '@/game/runSetup';
import { startBoss } from '@/sim/boss';
import type { Checkpoint, DifficultyId, SectorId, ThreatId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, makeRun, type RunOptions } from '../helpers';

const watcher = (p: Profile): FlightWatcher => new FlightWatcher(p, () => {});

/** Saved in front of the boss of the first level. */
const saved = (o: Partial<Checkpoint> = {}): Checkpoint => {
  const w = emptyRun();
  w.stats.salvage = 100;
  w.stats.kills = 40;
  w.stats.time = 90;
  w.score.points = 9000;
  w.taken.push({ kind: 'power', id: 'wings', ranks: 1 });
  w.save(4);
  return { ...w.checkpoint!, ...o };
};

const settled = (p: Profile, w: World, cleared: boolean): ReturnType<typeof settle> =>
  settle(p, w, watcher(p), cleared, 1000);
const flight = (o: RunOptions = {}): World => makeRun({ sector: 'rime', ...o });
/** The last ship is gone. */
const lose = (p: Profile, w: World): ReturnType<typeof settle> => {
  w.phase = 'over';
  return settled(p, w, false);
};
const setup = (o: Partial<RunSetup> = {}): RunSetup => ({
  mode: 'sector',
  sector: 'rime',
  difficulty: 'medium',
  seed: 1,
  ...o,
});

describe('what a profile remembers between two tries', () => {
  it('reads a checkpoint back exactly as it was', () => {
    const p: Profile = {
      ...newProfile(),
      checkpoints: { rime: { difficulty: 'medium', from: saved() } },
      met: ['mite', 'rock'],
      learned: ['move', 'dash'],
      losses: { rime: 2 },
    };
    expect(readProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it.each<[string, unknown]>([
    ['a stage that does not exist', { difficulty: 'medium', from: { ...saved(), stage: 9 } }],
    ['a stage that is only half a number', { difficulty: 'medium', from: { ...saved(), stage: 2.5 } }],
    ['a weapon that does not exist', { difficulty: 'medium', from: { ...saved(), weapon: 'axe' } }],
    ['no plane', { difficulty: 'medium' }],
    ['only a word', 'rime'],
  ])('forgets a checkpoint with %s', (_name, rime) => {
    expect(readProfile({ checkpoints: { rime, mars: { difficulty: 'medium', from: saved() } } }).checkpoints).toEqual(
      {},
    );
  });

  it('repairs numbers inside of it', () => {
    const from = { ...saved(), level: 99, points: Number.NaN, stats: { kills: -4 }, taken: ['x', saved().taken[0]] };
    const { rime } = readProfile({ checkpoints: { rime: { difficulty: 'medium', from } } }).checkpoints;
    expect(rime!.from.level).toBeLessThanOrEqual(6);
    expect(rime!.from.points).toBe(0);
    expect(rime!.from.stats).toMatchObject({ kills: 0, time: 0 });
    expect(rime!.from.taken).toEqual(saved().taken);
    // And one can fly with it.
    expect(flight({ from: rime!.from }).player.alive).toBe(true);
  });

  it('somebody who has already won levels knows everything that lives there', () => {
    const won = { cleared: true, rank: 'B', score: 1, time: 1, difficulty: 'pilot' };
    const { met } = readProfile({ sectors: { rime: won, tempest: won, foundry: { ...won, cleared: false } } });
    expect(new Set(met)).toEqual(new Set([...SECTORS.rime.fresh, ...SECTORS.tempest.fresh]));
    expect(readProfile({}).met).toEqual([]);
    expect(readProfile({ met: ['mite', 'unicorn', 'mite'] }).met).toEqual(['mite']);
  });

  it('and has been to flight school. The old hints alone do not count', () => {
    const rime = { cleared: true, rank: 'B', score: 1, time: 1, difficulty: 'pilot' };
    expect(readProfile({ lesson: true, sectors: { rime } }).learned).toEqual(LESSON_ORDER);
    expect(readProfile({ lesson: true }).learned).toEqual([]);
    expect(readProfile({ learned: ['dash', 'juggling'] }).learned).toEqual(['dash']);
  });

  it('goes on from there only in the same mode or an easier one', () => {
    const p = (difficulty: DifficultyId): Profile => ({
      ...newProfile(),
      difficulty,
      checkpoints: { rime: { difficulty: 'medium', from: saved() } },
    });
    expect(resumeFor(p('medium'), 'rime')?.stage).toBe(4);
    expect(resumeFor(p('easy'), 'rime')?.stage).toBe(4);
    expect(resumeFor(p('hard'), 'rime')).toBeNull();
    expect(resumeFor(p('medium'), 'tempest')).toBeNull();
  });

  it('keeps the furthest checkpoint of each level, but never one that is of no use in this mode', () => {
    const at = (stage: number): Checkpoint => saved({ stage });
    let p = newProfile();
    const reach = (sector: SectorId, stage: number, difficulty: DifficultyId = 'medium'): number => {
      p = { ...p, ...keepCheckpoint(p, sector, difficulty, at(stage)) };
      return p.checkpoints[sector]!.from.stage;
    };
    expect(reach('rime', 2)).toBe(2);
    expect(reach('rime', 4)).toBe(4);
    expect(reach('rime', 2)).toBe(4);
    expect(reach('tempest', 2)).toBe(2);
    expect(p.checkpoints.rime!.from.stage).toBe(4);
    // On Easy the one from Medium still counts, on Hard it does not.
    expect(reach('rime', 1, 'easy')).toBe(4);
    expect(reach('rime', 1, 'hard')).toBe(1);
    expect(p.checkpoints.rime!.difficulty).toBe('hard');
  });
});

describe('what a flight starts with', () => {
  it('the first one teaches everything and knows nobody', () => {
    const c = configFor(setup(), newProfile());
    expect(c.lessons).toEqual(LESSON_ORDER);
    expect(c.known).toEqual([]);
    expect(c).toMatchObject({ tries: 0 });
    expect(c.from).toBeUndefined();
  });

  it('later ones only teach what is left, unless the pilot wants to go back to school', () => {
    const p: Profile = { ...newProfile(), learned: ['move', 'fire'] };
    expect(configFor(setup(), p).lessons).toEqual(LESSON_ORDER.slice(2));
    expect(configFor(setup({ school: true }), p).lessons).toEqual(LESSON_ORDER);
    // Only the first level is a school. Nowhere else there is anything to skip.
    expect(configFor(setup({ sector: 'cinder' }), p).lessons).toEqual([]);
  });

  it('goes on from the checkpoint only when the pilot asks for it', () => {
    const p: Profile = {
      ...newProfile(),
      losses: { rime: 2 },
      checkpoints: { rime: { difficulty: 'medium', from: saved() } },
    };
    expect(configFor(setup(), p).from).toBeUndefined();
    expect(configFor(setup({ again: true }), p)).toMatchObject({ from: { stage: 4 }, tries: 2 });
    expect(configFor(setup({ again: true, difficulty: 'hard' }), p).from).toBeUndefined();
  });

  it('Endless has no checkpoints and no school, but it introduces everybody as well', () => {
    const p: Profile = { ...newProfile(), met: ['mite'] };
    const c = configFor(setup({ mode: 'endless', again: true }), p);
    expect(c).toMatchObject({ mode: 'endless', known: ['mite'] });
    for (const key of ['from', 'lessons', 'cards', 'tries'] as const) expect(c[key]).toBeUndefined();
  });
});

describe('a lost flight', () => {
  it('counts, until the level is won', () => {
    const one = lose(newProfile(), flight()).profile;
    const two = lose(one, flight()).profile;
    expect(two.losses).toEqual({ rime: 2 });
    expect(settled(two, flight(), true).profile.losses).toEqual({});
  });

  it('leaving a flight is not a loss', () => {
    expect(settled(newProfile(), flight(), false).profile.losses).toEqual({});
  });

  it('is paid only once, however often the last part is flown again', () => {
    const p = { ...newProfile(), salvage: 100 };
    const w = flight({ from: saved() });
    expect(w.stats.salvage).toBe(100);
    w.stats.salvage += 30;
    w.stats.kills += 5;
    const { profile, result } = lose(p, w);
    expect(profile.salvage).toBe(130);
    expect(result.salvage).toBe(30);
    expect(profile.totals).toMatchObject({ kills: 5, salvage: 30 });
  });

  it('a won one still counts the whole level for the rank and pays for it', () => {
    const p = { ...newProfile(), salvage: 100 };
    const w = flight({ from: saved() });
    w.stats.salvage += 30;
    const { profile, result } = settled(p, w, true);
    // The bonus for the rank is a part of everything that was found in the level.
    expect(result.salvage).toBe(30);
    expect(profile.salvage).toBe(100 + 30 + result.bonus + result.first);
    expect(profile.sectors.rime!.time).toBeGreaterThanOrEqual(90);
  });

  it('remembers what the pilot has met, and forgets the checkpoint only when the level is won', () => {
    const p: Profile = { ...newProfile(), checkpoints: { rime: { difficulty: 'medium', from: saved() } } };
    const w = flight({ known: ['rock'] });
    w.known.add('mite');
    const lost = lose(p, w).profile;
    expect(lost.met).toEqual(['mite', 'rock']);
    expect(lost.checkpoints).toEqual(p.checkpoints);
    expect(settled(p, w, true).profile.checkpoints).toEqual({});
    // A win somewhere else does not touch it.
    const other = flight({ sector: 'tempest' });
    expect(settled(p, other, true).profile.checkpoints).toEqual(p.checkpoints);
  });

  it('winning the first level ends the flight school', () => {
    const p: Profile = { ...newProfile(), learned: ['move'] };
    expect(lose(p, flight()).profile.learned).toEqual(['move']);
    expect(settled(p, flight(), true).profile.learned).toEqual(LESSON_ORDER);
  });

  it('says what hit the ship, most of all what took the last one', () => {
    const w = flight();
    const hits: Partial<Record<ThreatId, number>> = { mite: 2, rock: 9, harrow: 5, comet: 1 };
    Object.assign(w.hitBy, hits);
    w.lastHit = 'comet';
    const { result } = lose(newProfile(), w);
    expect(result.killer).toBe('comet');
    expect(result.hits).toEqual([
      ['comet', 1],
      ['rock', 9],
      ['harrow', 5],
    ]);
    for (const [id] of result.hits) expect(THREATS[id].answer).not.toBe('');
  });

  it('says how many ships come along next time', () => {
    const next = (difficulty: DifficultyId, before: number): number => {
      const p = { ...newProfile(), losses: { rime: before } };
      const { ships, reserve } = lose(p, flight({ difficulty, tries: before })).result;
      expect(ships - reserve).toBe(3);
      return ships;
    };
    expect(next('medium', 0)).toBe(4);
    expect(next('medium', 1)).toBe(5);
    expect(next('medium', 9)).toBe(3 + DIFFICULTIES.medium.reserves);
    expect(next('hard', 3)).toBe(3);
  });

  it('offers an easier mode from the second loss in a row on, but never forces it', () => {
    const offer = (difficulty: DifficultyId, before: number): DifficultyId | null => {
      const p = { ...newProfile(), difficulty, losses: { rime: before } };
      const { profile, result } = lose(p, flight({ difficulty }));
      expect(profile.difficulty).toBe(difficulty);
      return result.easier;
    };
    expect(offer('medium', 0)).toBeNull();
    expect(offer('medium', 1)).toBe('easy');
    expect(offer('hard', 1)).toBe('medium');
    expect(offer('easy', 5)).toBeNull();
  });

  it('shows how far this try came, and the best one so far', () => {
    const w = flight();
    w.waveIndex = 3;
    const { profile, result } = lose(newProfile(), w);
    expect(result).toMatchObject({ wave: 3, bestWave: 0, checkpoint: null });
    const again = flight({ from: saved() });
    again.waveIndex = 8;
    const p = { ...profile, ...keepCheckpoint(profile, 'rime', 'medium', saved()) };
    expect(lose(p, again).result).toMatchObject({ wave: 8, bestWave: 3, checkpoint: 4 });
  });

  it('and how little of the boss was left in the best one', () => {
    const atBoss = (left: number): World => {
      const w = flight();
      w.waveIndex = SECTORS.rime.waves;
      startBoss(w, 'harrow');
      w.boss!.hp = w.boss!.maxHp * left;
      return w;
    };
    const first = lose(newProfile(), atBoss(0.4));
    expect(first.result).toMatchObject({ bestWave: 0, bestLeft: null });
    expect(first.result.bossLeft).toBeCloseTo(0.4);
    const second = lose(first.profile, atBoss(0.7));
    expect(second.result.bestLeft).toBeCloseTo(0.4);
    const third = lose(second.profile, atBoss(0.1));
    expect(third.result.bestLeft).toBeCloseTo(0.4);
    expect(lose(third.profile, flight()).result.bestLeft).toBeCloseTo(0.1);
    // And the save remembers it.
    expect(readProfile(JSON.parse(JSON.stringify(third.profile)))).toEqual(third.profile);
  });
});
