import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '@/content/enemies';
import { TWIST_ORDER, TWISTS } from '@/content/twists';
import { dailyFor, dayOf } from '@/game/daily';
import { newProfile, readProfile, type Profile } from '@/game/profile';
import { configFor } from '@/game/runSetup';
import { settle } from '@/game/results';
import { FlightWatcher } from '@/game/achievements';
import { SECTOR_ORDER } from '@/content/sectors';
import { makeRun } from '../helpers';

const pilot = (n: number): Profile => ({
  ...newProfile(),
  sectors: Object.fromEntries(
    SECTOR_ORDER.slice(0, n).map((id) => [id, { cleared: true, rank: 'A', score: 1, time: 1, difficulty: 'medium' }]),
  ),
});
const DAYS = Array.from({ length: 60 }, (_, i) => dayOf(new Date(2027, 0, 1 + i)));

describe('the flight of the day', () => {
  it('is the same for everybody on one day, and another one tomorrow', () => {
    expect(dayOf(new Date(2027, 0, 9, 23, 59))).toBe(20270109);
    expect(dailyFor(pilot(10), 20270109)).toEqual(dailyFor(pilot(10), 20270109));
    const all = DAYS.map((d) => dailyFor(pilot(10), d)!);
    expect(new Set(all.map((d) => d.sector)).size).toBeGreaterThan(7);
    expect(new Set(all.map((d) => d.twist))).toEqual(new Set(TWIST_ORDER));
    // Never the same place two days in a row.
    all.forEach((d, i) => expect(i > 0 && d.sector === all[i - 1]!.sector).toBe(false));
  });

  it('only goes where the pilot has been', () => {
    expect(dailyFor(newProfile(), 20270109)).toBeNull();
    for (const day of DAYS) expect(['rime', 'tempest']).toContain(dailyFor(pilot(2), day)!.sector);
  });

  it('has one rule that is different, and every rule is worth something', () => {
    for (const id of TWIST_ORDER) {
      const { name, text, change } = TWISTS[id];
      expect(name.length).toBeGreaterThan(3);
      expect(text).toMatch(/^[A-Z].*\.$/);
      const w = makeRun({ twist: id });
      expect(w.difficulty).not.toEqual(DIFFICULTIES.medium);
      expect(Object.keys(change).length).toBeGreaterThan(0);
    }
    expect(makeRun({}).difficulty).toEqual(DIFFICULTIES.medium);
  });

  it('takes nothing away and changes nothing in the story', () => {
    const p = { ...pilot(4), losses: { rime: 2 } };
    const setup = { mode: 'sector', sector: 'rime', difficulty: 'medium', seed: 3, daily: 20270109 } as const;
    const config = configFor({ ...setup, twist: 'swarm' }, p);
    expect(config.twist).toBe('swarm');
    expect(config.tries).toBe(0);
    const w = makeRun({ sector: 'rime', twist: 'swarm' });
    w.score.points = 5000;
    const after = settle(p, w, new FlightWatcher(p, () => {}), false, 0, 20270109);
    expect(after.profile.losses).toEqual({ rime: 2 });
    expect(after.profile.sectors).toEqual(p.sectors);
    expect(after.profile.daily).toEqual({ day: 20270109, score: 5000 });
    expect(after.result).toMatchObject({ daily: true, best: true, checkpoint: null, easier: null });
    // A worse second try does not take the first one away, and a new day starts at zero.
    w.score.points = 100;
    expect(settle(after.profile, w, new FlightWatcher(p, () => {}), false, 0, 20270109).profile.daily.score).toBe(5000);
    expect(settle(after.profile, w, new FlightWatcher(p, () => {}), false, 0, 20270110).profile.daily).toEqual({
      day: 20270110,
      score: 100,
    });
  });

  it('survives saving', () => {
    const p = { ...newProfile(), daily: { day: 20270109, score: 77 } };
    expect(readProfile(JSON.parse(JSON.stringify(p))).daily).toEqual(p.daily);
    expect(readProfile({ daily: 'x' }).daily).toEqual({ day: 0, score: 0 });
  });
});
