import { describe, expect, it } from 'vitest';
import { DIFFICULTY_ORDER } from '@/content/enemies';
import { GOALS } from '@/content/goals';
import { SECTOR_ORDER } from '@/content/sectors';
import { medalCount, medalsFor, nextGoal } from '@/game/medals';
import { newProfile, readProfile, type Profile } from '@/game/profile';
import type { RunStats } from '@/sim/types';

const flown = (o: Partial<RunStats> = {}): RunStats => ({
  time: 260,
  shots: 100,
  hits: 0,
  kills: 10,
  spawned: 20,
  rocks: 0,
  grazes: 0,
  pickups: 0,
  salvage: 0,
  hullDamage: 0,
  shieldDamage: 0,
  deaths: 0,
  novas: 9,
  overdrives: 0,
  bestMultiplier: 1,
  bossTime: 300,
  ...o,
});
const win = (p: Profile, ...ids: (typeof SECTOR_ORDER)[number][]): Profile => ({
  ...p,
  sectors: Object.fromEntries(
    ids.map((id) => [id, { cleared: true, rank: 'A', score: 1, time: 1, difficulty: 'medium' }]),
  ),
});

describe('three medals in every level', () => {
  it('are for the win, for bringing every ship home, and for a goal of its own', () => {
    expect(medalsFor('rime', flown({ deaths: 2, grazes: 0 }))).toEqual([true, false, false]);
    expect(medalsFor('rime', flown())).toEqual([true, true, false]);
    for (const id of SECTOR_ORDER) {
      const { text } = GOALS[id];
      expect(text, id).toMatch(/^[A-Z].*\d.*\.$|^[A-Z].*(no|No|without) .*\.$/);
      expect(text.length).toBeLessThan(60);
    }
    expect(new Set(SECTOR_ORDER.map((id) => GOALS[id].text)).size).toBe(SECTOR_ORDER.length);
  });

  it('every goal can be reached and can be missed', () => {
    const best = flown({
      time: 60,
      hits: 95,
      kills: 20,
      grazes: 500,
      pickups: 90,
      salvage: 9999,
      novas: 0,
      overdrives: 20,
      bestMultiplier: 8,
      bossTime: 10,
      rocks: 400,
    });
    for (const id of SECTOR_ORDER) {
      expect(GOALS[id].met(best), id).toBe(true);
      expect(GOALS[id].met(flown({ hullDamage: 500, shieldDamage: 500, time: 900 })), id).toBe(false);
    }
  });

  it('are kept for each mode, and old saves have one for every level that was won', () => {
    const p = { ...newProfile(), medals: { rime: { easy: 7, hard: 1 } } };
    expect(medalCount(p)).toBe(4);
    expect(medalCount(p, 'easy')).toBe(3);
    expect(readProfile(JSON.parse(JSON.stringify(p))).medals).toEqual(p.medals);
    const old = win(newProfile(), 'rime', 'tempest') as Partial<Profile>;
    delete old.medals;
    expect(readProfile(JSON.parse(JSON.stringify(old))).medals).toEqual({
      rime: { medium: 1 },
      tempest: { medium: 1 },
    });
    expect(readProfile({ medals: { rime: { easy: 99, no: 1 }, nowhere: 3 } }).medals).toEqual({ rime: { easy: 7 } });
  });
});

describe('the next goal', () => {
  it('is always one small step, never a lock', () => {
    const p = newProfile();
    expect(nextGoal(p)).toBe('Rime Belt');
    expect(nextGoal({ ...p, reached: { rime: 9.6 } })).toBe('Harrow had 40% left');
    expect(nextGoal({ ...p, reached: { rime: 4 } })).toBe('Rime Belt, best wave 4');
    const all = { ...win(p, ...SECTOR_ORDER), starsBack: true };
    expect(nextGoal(all)).toMatch(/^\d+ medals left on Medium$/);
    const done = Object.fromEntries(
      SECTOR_ORDER.map((id) => [id, Object.fromEntries(DIFFICULTY_ORDER.map((d) => [d, 7]))]),
    );
    expect(nextGoal({ ...all, medals: done })).toBe('Every medal is yours');
  });
});
