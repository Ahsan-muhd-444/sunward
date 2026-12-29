import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import { SHIPS, UPGRADE_ORDER, UPGRADES, upgradeCost } from '@/content/ships';
import type { SectorId } from '@/sim/types';
import {
  addScore,
  buyShip,
  buyUpgrade,
  endlessOpen,
  MAX_SCORES,
  mergeSector,
  newProfile,
  nextSector,
  readProfile,
  refundUpgrades,
  sectorOpen,
  skyFor,
  type Profile,
  type ScoreEntry,
  type SectorRecord,
} from '@/game/profile';

const clear = (o: Partial<SectorRecord> = {}): SectorRecord => ({
  cleared: true,
  rank: 'B',
  score: 1000,
  time: 200,
  difficulty: 'medium',
  ...o,
});
const entry = (score: number, at = 0): ScoreEntry => ({
  score,
  mode: 'sector',
  sector: 'rime',
  wave: 0,
  rank: 'B',
  ship: 'kestrel',
  difficulty: 'medium',
  at,
});

describe('reading a saved game', () => {
  it('gives back exactly what was saved', () => {
    const p: Profile = {
      ...newProfile(),
      salvage: 1234,
      ship: 'mistral',
      owned: ['kestrel', 'mistral'],
      weapons: { kestrel: 'lance', mistral: 'pulse', bastion: 'lance' },
      upgrades: { hull: 3, nova: 5 },
      difficulty: 'hard',
      sectors: { rime: clear({ rank: 'S' }), tempest: clear({ cleared: false, rank: 'D' }) },
      endlessWave: 12,
      endlessScore: 99_000,
      scores: [entry(5000, 3), entry(4000, 2)],
      achievements: { rime: 17, photo: 20 },
      totals: { ...newProfile().totals, kills: 321, time: 4000 },
      learned: ['move', 'fire'],
      finished: true,
      starsBack: true,
    };
    expect(readProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it.each<[string, unknown]>([
    ['nothing', null],
    ['a text', 'hello'],
    ['a list', [1, 2, 3]],
    ['an empty object', {}],
    [
      'fields of the wrong kind',
      { salvage: 'lots', owned: 'all', ship: 7, upgrades: [], sectors: 5, scores: {}, totals: null, achievements: 'x' },
    ],
  ])('starts fresh from %s', (_name, raw) => {
    expect(readProfile(raw)).toEqual(newProfile());
  });

  it('repairs numbers that make no sense', () => {
    const p = readProfile({
      salvage: -500,
      upgrades: { hull: 99, shield: -3, damage: 2.9, unknown: 5 },
      sectors: { rime: { cleared: true, rank: 'Z', score: Number.NaN, time: -4 }, mars: { cleared: true } },
      totals: { kills: Infinity, runs: 4 },
      achievements: { rime: 5, cheated: 1 },
    });
    expect(p.salvage).toBe(0);
    expect(p.upgrades).toEqual({ hull: 5, damage: 2 });
    expect(p.sectors).toEqual({ rime: { cleared: true, rank: 'D', score: 0, time: 0, difficulty: 'medium' } });
    expect(p.totals).toMatchObject({ kills: 0, runs: 4 });
    expect(p.achievements).toEqual({ rime: 5 });
  });

  it('never flies a ship that is not owned', () => {
    expect(readProfile({ ship: 'bastion', owned: ['kestrel'] }).ship).toBe('kestrel');
    expect(readProfile({ ship: 'bastion', owned: ['bastion'] })).toMatchObject({
      ship: 'bastion',
      owned: ['kestrel', 'bastion'],
    });
  });

  it('Hard is open from the first flight on', () => {
    expect(readProfile({ difficulty: 'hard' }).difficulty).toBe('hard');
  });

  // Versions 1 and 2 had four difficulties with other names.
  it.each([
    ['cadet', 'easy'],
    ['pilot', 'medium'],
    ['ace', 'hard'],
    ['eclipse', 'hard'],
  ])('knows what %s was called: %s', (before, now) => {
    const p = readProfile({
      difficulty: before,
      sectors: { rime: { cleared: true, rank: 'A', score: 5, time: 9, difficulty: before } },
      scores: [{ ...entry(5000), difficulty: before }],
    });
    expect(p.difficulty).toBe(now);
    expect(p.sectors.rime!.difficulty).toBe(now);
    expect(p.scores[0]!.difficulty).toBe(now);
  });

  it('a save from before the second half keeps everything and goes on behind the sun', () => {
    const { starsBack: _, ...old } = {
      ...newProfile(),
      finished: true,
      salvage: 900,
      difficulty: 'hard' as const,
      sectors: Object.fromEntries(SECTOR_ORDER.slice(0, 5).map((id) => [id, clear()])),
      achievements: { corona: 4 },
    };
    const p = readProfile(JSON.parse(JSON.stringify(old)));
    expect(p).toMatchObject({ ...old, starsBack: false });
    expect(nextSector(p)).toBe('wake');
    expect(sectorOpen(p, 'wake')).toBe(true);
    expect(sectorOpen(p, 'beacon')).toBe(false);
  });
});

describe('the way through the campaign', () => {
  it('opens one sector after the other', () => {
    const p = newProfile();
    SECTOR_ORDER.forEach((id, i) => {
      expect(nextSector(p)).toBe(id);
      expect(sectorOpen(p, id)).toBe(true);
      if (SECTOR_ORDER[i + 1]) expect(sectorOpen(p, SECTOR_ORDER[i + 1]!)).toBe(false);
      p.sectors[id] = clear();
    });
    // Whoever has won them all goes back to the last one.
    expect(nextSector(p)).toBe('horizon');
  });

  it('a lost flight opens nothing', () => {
    const p = { ...newProfile(), sectors: { rime: clear({ cleared: false }) } };
    expect(sectorOpen(p, 'tempest')).toBe(false);
    expect(endlessOpen(p)).toBe(false);
    p.sectors.rime = clear();
    expect(endlessOpen(p)).toBe(true);
  });
});

describe('the sky behind the menus', () => {
  const at = (finished: boolean, starsBack: boolean, sector: SectorId): unknown =>
    skyFor({ finished, starsBack }, sector);

  it('has a shell around the sun until it is broken, and a hungry hole until the last boss is down', () => {
    expect(at(false, false, 'corona')).toEqual({ sunFree: 0, starlight: 1 });
    expect(at(true, false, 'corona')).toEqual({ sunFree: 1, starlight: 1 });
    // The hole stays as it is when the shell breaks, and so does the star that was put out.
    for (const id of ['beacon', 'horizon'] as const) {
      expect(at(true, false, id), id).toEqual({ sunFree: 0, starlight: 1 });
      expect(at(true, true, id), id).toEqual({ sunFree: 1, starlight: 2 });
    }
  });

  it('is full of stars everywhere once they are back', () => {
    for (const id of SECTOR_ORDER) expect(at(true, true, id), id).toEqual({ sunFree: 1, starlight: 2 });
  });
});

describe('the hangar', () => {
  it('sells a ship only once and only for enough salvage', () => {
    const { cost } = SHIPS.mistral;
    const poor = { ...newProfile(), salvage: cost - 1 };
    expect(buyShip(poor, 'mistral')).toBeNull();
    const p = { ...poor, salvage: cost + 10 };
    const after = { ...p, ...buyShip(p, 'mistral') };
    expect(after).toMatchObject({ salvage: 10, owned: ['kestrel', 'mistral'], ship: 'mistral' });
    expect(buyShip({ ...after, salvage: 99_999 }, 'mistral')).toBeNull();
  });

  it('sells upgrades up to the highest level', () => {
    let p = { ...newProfile(), salvage: 1_000_000 };
    for (let i = 0; i < UPGRADES.hull.max; i++) {
      const before = p.salvage;
      p = { ...p, ...buyUpgrade(p, 'hull')! };
      expect(before - p.salvage).toBe(upgradeCost('hull', i));
    }
    expect(p.upgrades.hull).toBe(UPGRADES.hull.max);
    expect(buyUpgrade(p, 'hull')).toBeNull();
  });

  it('gives back every bit of salvage', () => {
    let p = { ...newProfile(), salvage: 60_000 };
    for (const id of UPGRADE_ORDER) for (let i = 0; i < 3; i++) p = { ...p, ...buyUpgrade(p, id) };
    expect(p.salvage).toBeLessThan(60_000);
    const back = { ...p, ...refundUpgrades(p) };
    expect(back.salvage).toBe(60_000);
    expect(back.upgrades).toEqual({});
  });
});

describe('records', () => {
  it('keep the best of every flight', () => {
    const first = mergeSector(undefined, clear({ rank: 'A', score: 5000, time: 180 }));
    const second = mergeSector(first, clear({ rank: 'C', score: 7000, time: 240 }));
    expect(second).toEqual(clear({ rank: 'A', score: 7000, time: 180 }));
  });

  it('a lost flight never takes anything away', () => {
    const won = clear({ rank: 'A', score: 5000, time: 180, difficulty: 'hard' });
    const lost = clear({ cleared: false, rank: 'D', score: 900, time: 20, difficulty: 'hard' });
    expect(mergeSector(won, lost)).toEqual(won);
    // But its score counts.
    expect(mergeSector(won, { ...lost, score: 8000 }).score).toBe(8000);
  });

  it('the first win after a lost flight counts in full', () => {
    const lost = mergeSector(undefined, clear({ cleared: false, rank: 'D', score: 900, time: 20 }));
    expect(lost).toMatchObject({ cleared: false, time: 0 });
    expect(mergeSector(lost, clear({ rank: 'C', time: 300 }))).toMatchObject({ cleared: true, rank: 'C', time: 300 });
  });

  it('the list of scores is sorted, limited, and says where a new one landed', () => {
    let scores: ScoreEntry[] = [];
    for (let i = 1; i <= 14; i++) scores = addScore(scores, entry(i * 100, i)).scores;
    expect(scores).toHaveLength(MAX_SCORES);
    expect(scores.map((s) => s.score)).toEqual([1400, 1300, 1200, 1100, 1000, 900, 800, 700, 600, 500]);
    expect(addScore(scores, entry(1250, 20)).place).toBe(2);
    expect(addScore(scores, entry(10, 20)).place).toBe(-1);
    // The same score later comes second.
    expect(addScore(scores, entry(1400, 99)).place).toBe(1);
  });
});

describe('saving in the browser', () => {
  beforeEach(() => vi.resetModules());

  const withStorage = async (storage: Partial<Storage> | undefined) => {
    vi.stubGlobal('localStorage', storage);
    return import('@/game/profile');
  };

  it('writes every change and reads it on the next start', async () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const first = await withStorage(storage);
    first.profile.set({ salvage: 777, learned: ['move'] });
    vi.resetModules();
    const second = await withStorage(storage);
    expect(second.profile.get()).toMatchObject({ salvage: 777, learned: ['move'] });
    expect([...data.keys()]).toEqual(['sunward:profile-3']);
  });

  it('everybody starts again once: a save from before the new start is not read, and not touched either', async () => {
    const old = JSON.stringify({
      salvage: 2150,
      sectors: { rime: { cleared: true, rank: 'A', score: 98000, time: 171 } },
    });
    const data = new Map([['sunward:profile', old]]);
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const m = await withStorage(storage);
    expect(m.profile.get()).toEqual(m.newProfile());
    m.profile.set({ salvage: 40 });
    expect(data.get('sunward:profile')).toBe(old);
    vi.resetModules();
    // Only once. What was won after that is still there the next time.
    expect((await withStorage(storage)).profile.get().salvage).toBe(40);
  });

  it('survives a damaged save', async () => {
    const m = await withStorage({ getItem: () => '{"salvage": 12', setItem: () => {} });
    expect(m.profile.get()).toEqual(m.newProfile());
  });

  it('survives a browser that blocks storage', async () => {
    const fail = (): never => {
      throw new Error('blocked');
    };
    const m = await withStorage({ getItem: fail, setItem: fail });
    expect(() => m.profile.set({ salvage: 5 })).not.toThrow();
    expect(m.profile.get().salvage).toBe(5);
  });
});
