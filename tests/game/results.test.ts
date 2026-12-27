import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, FlightWatcher, type AchievementId } from '@/game/achievements';
import { newProfile, type Profile } from '@/game/profile';
import { betterRank, RANK_BONUS, RANKS, rankRun } from '@/game/rank';
import { award, settle } from '@/game/results';
import { ICONS } from '@/content/icons';
import { SECTOR_ORDER } from '@/content/sectors';
import type { SimEvent } from '@/sim/events';
import type { RunStats } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, type RunOptions } from '../helpers';

const PERFECT: Partial<RunStats> = {
  kills: 100,
  spawned: 100,
  shots: 1000,
  hits: 600,
  bestMultiplier: 8,
  grazes: 40,
  hullDamage: 0,
  deaths: 0,
  salvage: 400,
  time: 200,
};

const flown = (stats: Partial<RunStats>, o: RunOptions = {}, score = 20_000): World => {
  const w = emptyRun(o);
  Object.assign(w.stats, stats);
  w.score.points = score;
  return w;
};
const rank = (stats: Partial<RunStats>): string => rankRun({ ...emptyRun().stats, ...PERFECT, ...stats }, 100).rank;
const watcher = (p: Profile, found: AchievementId[] = []): FlightWatcher =>
  new FlightWatcher(p, (id) => found.push(id));

describe('rank', () => {
  it('a perfect flight is an S, a lost ship never is', () => {
    expect(rank({})).toBe('S');
    expect(rank({ deaths: 1 })).not.toBe('S');
  });

  it('gets worse step by step', () => {
    const order = [
      rank({}),
      rank({ hullDamage: 70, bestMultiplier: 6 }),
      rank({ hullDamage: 80, bestMultiplier: 5, kills: 85, grazes: 10 }),
      rank({ hullDamage: 110, bestMultiplier: 5, kills: 85, grazes: 10, deaths: 1 }),
      rank({ hullDamage: 400, bestMultiplier: 1, kills: 30, grazes: 0, deaths: 3 }),
    ];
    expect(order).toEqual(['S', 'A', 'B', 'C', 'D']);
  });

  it('explains itself: the parts add up to at most 100 points', () => {
    const { lines, points } = rankRun({ ...emptyRun().stats, ...PERFECT }, 100);
    expect(lines.reduce((sum, l) => sum + l.max, 0)).toBe(100);
    expect(points).toBe(100);
    for (const l of lines) expect(l.part).toBe(1);
  });

  it('survives a flight without a single shot or enemy', () => {
    const { lines, points } = rankRun(emptyRun().stats, 100);
    for (const l of lines) expect(Number.isFinite(l.part)).toBe(true);
    expect(points).toBeGreaterThanOrEqual(0);
  });

  it('a better rank pays more', () => {
    const bonus = RANKS.map((r) => RANK_BONUS[r]);
    expect(bonus).toEqual([...bonus].sort((a, b) => a - b));
    expect(betterRank('A', 'C')).toBe('A');
    expect(betterRank('C', 'A')).toBe('A');
    expect(betterRank(undefined, 'D')).toBe('D');
  });
});

describe('after a flight', () => {
  it('the first win pays a bonus and opens the next sector and Endless', () => {
    const p = newProfile();
    const { profile, result } = settle(p, flown(PERFECT), watcher(p), true, 1000);
    expect(result).toMatchObject({
      cleared: true,
      salvage: 400,
      bonus: 200,
      first: 250,
      best: true,
      place: 0,
      unlocked: ['tempest', 'endless'],
      finale: false,
    });
    expect(profile.salvage).toBe(850);
    expect(profile.sectors.rime).toMatchObject({ cleared: true, rank: 'S', score: 20_000, time: 200 });
    expect(profile.totals).toMatchObject({ runs: 1, kills: 100, salvage: 850 });
    // The old profile is left alone.
    expect(p).toEqual(newProfile());
  });

  it('winning again pays no first bonus and unlocks nothing', () => {
    const p = newProfile();
    const once = settle(p, flown(PERFECT), watcher(p), true, 1000).profile;
    const { result } = settle(once, flown(PERFECT, {}, 15_000), watcher(once), true, 2000);
    expect(result).toMatchObject({ first: 0, best: false, place: 1, unlocked: [] });
  });

  it('a lost flight keeps the salvage but gets no rank', () => {
    const p = newProfile();
    const { profile, result } = settle(p, flown({ ...PERFECT, deaths: 3 }), watcher(p), false, 1000);
    expect(result).toMatchObject({ cleared: false, rank: null, bonus: 0, first: 0, place: -1, unlocked: [] });
    expect(profile.salvage).toBe(400);
    expect(profile.sectors.rime).toMatchObject({ cleared: false });
    expect(profile.scores).toEqual([]);
  });

  it('beating the last boss finishes the campaign exactly once', () => {
    const p: Profile = {
      ...newProfile(),
      sectors: Object.fromEntries(
        SECTOR_ORDER.slice(0, 4).map((id) => [
          id,
          { cleared: true, rank: 'B', score: 1, time: 1, difficulty: 'pilot' },
        ]),
      ),
    };
    const first = settle(p, flown(PERFECT, { sector: 'corona' }), watcher(p), true, 1000);
    expect(first.result).toMatchObject({ finale: true, unlocked: ['eclipse'] });
    expect(first.profile.finished).toBe(true);
    const again = settle(first.profile, flown(PERFECT, { sector: 'corona' }), watcher(first.profile), true, 2000);
    expect(again.result.finale).toBe(false);
  });

  it('endless flights count waves and always make a score', () => {
    const p = { ...newProfile(), endlessWave: 4 };
    const w = flown({ ...PERFECT, deaths: 3 }, { mode: 'endless' });
    w.waveIndex = 9;
    const { profile, result } = settle(p, w, watcher(p), false, 1000);
    expect(result).toMatchObject({ mode: 'endless', wave: 9, bestWave: 4, best: true, place: 0 });
    expect(profile).toMatchObject({ endlessWave: 9, endlessScore: 20_000 });
    expect(profile.sectors).toEqual({});
    expect(profile.scores[0]).toMatchObject({ mode: 'endless', wave: 9, rank: null });
  });

  it('knows how close a lost boss fight was', () => {
    const p = newProfile();
    const w = flown(PERFECT);
    w.boss = { hp: 25, maxHp: 100 } as World['boss'];
    expect(settle(p, w, watcher(p), false, 1000).result.bossLeft).toBe(0.25);
  });
});

describe('achievements', () => {
  it('are all different and complete', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(new Set(ACHIEVEMENTS.map((a) => a.name)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      expect(ICONS[a.icon]).toBeDefined();
      expect(a.reward).toBeGreaterThan(0);
    }
  });

  it('pay their reward only once', () => {
    const p = newProfile();
    const patch = award(p, 'photo', 5)!;
    expect(patch.salvage).toBe(50);
    expect(award({ ...p, ...patch }, 'photo', 9)).toBeNull();
  });

  const kill = (enemy: 'mite' | 'mine' = 'mite'): SimEvent => ({
    t: 'kill',
    enemy,
    elite: false,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    r: 1,
    score: 1,
    mult: 1,
  });
  const watch = (before: Partial<Profile> = {}): { w: World; found: AchievementId[]; f: FlightWatcher } => {
    const found: AchievementId[] = [];
    return { w: emptyRun(), found, f: watcher({ ...newProfile(), ...before }, found) };
  };

  it('six kills with one Nova', () => {
    const { w, found, f } = watch();
    f.handle([{ t: 'nova', x: 0, z: 0 }], w);
    for (let i = 0; i < 5; i++) f.handle([kill()], w);
    expect(found).toEqual([]);
    f.handle([kill()], w);
    expect(found).toEqual(['nova']);
  });

  it('kills long after the Nova do not count', () => {
    const { w, found, f } = watch();
    f.handle([{ t: 'nova', x: 0, z: 0 }], w);
    w.time += 5;
    for (let i = 0; i < 9; i++) f.handle([kill()], w);
    expect(found).toEqual([]);
  });

  it('twelve kills in one Overdrive', () => {
    const { w, found, f } = watch();
    for (let i = 0; i < 11; i++) f.handle([kill()], w);
    w.player.overdriveT = 3;
    f.handle([{ t: 'overdrive', on: true }], w);
    for (let i = 0; i < 11; i++) f.handle([kill()], w);
    expect(found).toEqual([]);
    f.handle([kill()], w);
    expect(found).toEqual(['overdrive']);
  });

  it('totals go on over many flights', () => {
    const totals = { ...newProfile().totals, mines: 198, rocks: 499, kills: 999 };
    const { w, found, f } = watch({ totals });
    f.handle([kill('mine')], w);
    expect(found).toEqual([]);
    f.handle([kill('mine')], w);
    w.stats.rocks = 1;
    f.handle([{ t: 'rockBreak', size: 0, x: 0, z: 0, vx: 0, vz: 0, rich: false, score: 1 }], w);
    w.stats.kills = 1;
    f.handle([kill()], w);
    expect(found).toEqual(['mines', 'rocks', 'thousand']);
  });

  it('a boss beaten quickly', () => {
    const { w, found, f } = watch();
    f.handle([{ t: 'bossStart', boss: 'harrow' }], w);
    w.stats.time += 24;
    f.handle([{ t: 'bossDown', boss: 'harrow', x: 0, z: 0, score: 1 }], w);
    expect(found).toEqual(['quick']);
    expect(f.bosses).toBe(1);
  });

  it('a clean flight earns everything it should', () => {
    const { w, found, f } = watch();
    Object.assign(w.stats, PERFECT);
    f.cleared(w, 'rime', 'S', newProfile());
    expect(found.sort()).toEqual(['rankS', 'rime', 'steady', 'sweep', 'untouched']);
  });

  it('a rough flight only earns the sector', () => {
    const { w, found, f } = watch();
    Object.assign(w.stats, PERFECT, { hullDamage: 30, kills: 80 });
    f.handle([{ t: 'dash', x: 0, z: 0, dirX: 1, dirZ: 0 }], w);
    f.cleared(w, 'rime', 'B', newProfile());
    expect(found).toEqual(['rime']);
  });

  it('the waves of Endless count only there', () => {
    const { w, found, f } = watch();
    f.handle([{ t: 'wave', index: 10, total: 0 }], w);
    expect(found).toEqual([]);
    f.handle([{ t: 'wave', index: 20, total: 0 }], emptyRun({ mode: 'endless' }));
    expect(found).toEqual(['wave10', 'wave20']);
  });
});
