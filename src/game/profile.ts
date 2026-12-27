import { DIFFICULTY_ORDER } from '@/content/enemies';
import { SECTOR_ORDER } from '@/content/sectors';
import {
  SHIP_ORDER,
  SHIPS,
  UPGRADE_ORDER,
  UPGRADES,
  upgradeCost,
  type UpgradeId,
  type UpgradeLevels,
} from '@/content/ships';
import type { DifficultyId, GameMode, SectorId, ShipId, WeaponId } from '@/sim/types';
import { ACHIEVEMENTS, type AchievementId } from './achievements';
import { betterRank, RANKS, type Rank } from './rank';
import { openFor, readRoad, type Road } from './road';
import { isRecord, load, num, oneOf, save } from './storage';
import { Store } from './store';

export interface SectorRecord {
  cleared: boolean;
  rank: Rank;
  score: number;
  /** Fastest clear in seconds. */
  time: number;
  difficulty: DifficultyId;
}

export interface ScoreEntry {
  score: number;
  mode: Exclude<GameMode, 'demo'>;
  sector: SectorId;
  /** Last wave reached, endless mode only. */
  wave: number;
  rank: Rank | null;
  ship: ShipId;
  difficulty: DifficultyId;
  /** Milliseconds since 1970. */
  at: number;
}

export interface Totals {
  runs: number;
  kills: number;
  mines: number;
  rocks: number;
  bosses: number;
  deaths: number;
  grazes: number;
  salvage: number;
  /** Seconds in the cockpit. */
  time: number;
}

export interface Profile {
  salvage: number;
  ship: ShipId;
  /** Chosen weapon of each ship. */
  weapons: Record<ShipId, WeaponId>;
  owned: ShipId[];
  upgrades: UpgradeLevels;
  difficulty: DifficultyId;
  sectors: Partial<Record<SectorId, SectorRecord>>;
  /** The powers that were chosen in each sector. */
  road: Road;
  endlessWave: number;
  endlessScore: number;
  /** The shell around the sun is broken: the end of the first half. */
  finished: boolean;
  /** The last boss behind the sun is down and the stars have come back: the end of the second half. */
  starsBack: boolean;
  scores: ScoreEntry[];
  achievements: Partial<Record<AchievementId, number>>;
  totals: Totals;
  /** Shown once: the flight lesson before the first run. */
  lesson: boolean;
}

export const MAX_SCORES = 10;

export const newProfile = (): Profile => ({
  salvage: 0,
  ship: 'kestrel',
  weapons: { kestrel: SHIPS.kestrel.weapon, mistral: SHIPS.mistral.weapon, bastion: SHIPS.bastion.weapon },
  owned: ['kestrel'],
  upgrades: {},
  difficulty: 'pilot',
  sectors: {},
  road: {},
  endlessWave: 0,
  endlessScore: 0,
  finished: false,
  starsBack: false,
  scores: [],
  achievements: {},
  totals: { runs: 0, kills: 0, mines: 0, rocks: 0, bosses: 0, deaths: 0, grazes: 0, salvage: 0, time: 0 },
  lesson: false,
});

/** Builds a valid profile out of whatever was saved. Unknown or damaged parts fall back to a fresh start. */
export const readProfile = (raw: unknown): Profile => {
  const p = newProfile();
  if (!isRecord(raw)) return p;
  p.salvage = Math.floor(num(raw.salvage, 0));
  if (Array.isArray(raw.owned))
    p.owned = SHIP_ORDER.filter((id) => id === 'kestrel' || (raw.owned as unknown[]).includes(id));
  p.ship = oneOf(raw.ship, p.owned, 'kestrel');
  if (isRecord(raw.upgrades)) {
    for (const id of UPGRADE_ORDER) {
      const level = Math.floor(num(raw.upgrades[id], 0, 0, UPGRADES[id].max));
      if (level > 0) p.upgrades[id] = level;
    }
  }
  p.finished = raw.finished === true;
  p.starsBack = raw.starsBack === true;
  p.lesson = raw.lesson === true;
  p.difficulty = oneOf(raw.difficulty, DIFFICULTY_ORDER, 'pilot');
  if (p.difficulty === 'eclipse' && !p.finished) p.difficulty = 'pilot';
  if (isRecord(raw.sectors)) {
    for (const id of SECTOR_ORDER) {
      const r = raw.sectors[id];
      if (!isRecord(r)) continue;
      p.sectors[id] = {
        cleared: r.cleared === true,
        rank: oneOf(r.rank, RANKS, 'D'),
        score: Math.floor(num(r.score, 0)),
        time: num(r.time, 0),
        difficulty: oneOf(r.difficulty, DIFFICULTY_ORDER, 'pilot'),
      };
    }
  }
  p.road = readRoad(raw.road);
  if (isRecord(raw.weapons)) {
    const { weapons } = openFor(p);
    for (const id of SHIP_ORDER) p.weapons[id] = oneOf(raw.weapons[id], weapons, p.weapons[id]);
  }
  p.endlessWave = Math.floor(num(raw.endlessWave, 0));
  p.endlessScore = Math.floor(num(raw.endlessScore, 0));
  if (Array.isArray(raw.scores)) {
    p.scores = raw.scores
      .filter(isRecord)
      .map((s): ScoreEntry => ({
        score: Math.floor(num(s.score, 0)),
        mode: oneOf(s.mode, ['sector', 'endless'] as const, 'sector'),
        sector: oneOf(s.sector, SECTOR_ORDER, 'rime'),
        wave: Math.floor(num(s.wave, 0)),
        rank: s.rank === null ? null : oneOf(s.rank, RANKS, 'D'),
        ship: oneOf(s.ship, SHIP_ORDER, 'kestrel'),
        difficulty: oneOf(s.difficulty, DIFFICULTY_ORDER, 'pilot'),
        at: num(s.at, 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES);
  }
  if (isRecord(raw.achievements)) {
    for (const a of ACHIEVEMENTS) {
      const at = raw.achievements[a.id];
      if (typeof at === 'number') p.achievements[a.id] = at;
    }
  }
  if (isRecord(raw.totals))
    for (const key of Object.keys(p.totals) as (keyof Totals)[]) p.totals[key] = num(raw.totals[key], 0);
  return p;
};

export const profile = new Store<Profile>(readProfile(load('profile')));
profile.subscribe(() => save('profile', profile.get()));

// ---------------------------------------------------------------- rules around the profile

/** A sector opens when the one before it has been cleared. */
export const sectorOpen = (p: Profile, id: SectorId): boolean => {
  const i = SECTOR_ORDER.indexOf(id);
  return i === 0 || p.sectors[SECTOR_ORDER[i - 1]!]?.cleared === true;
};

export const endlessOpen = (p: Profile): boolean => p.sectors.rime?.cleared === true;

/** Where "Continue" leads: the first sector that is not cleared yet. */
export const nextSector = (p: Profile): SectorId =>
  SECTOR_ORDER.find((id) => !p.sectors[id]?.cleared) ?? SECTOR_ORDER[SECTOR_ORDER.length - 1]!;

/** What the player has won back for the sky. */
export interface SkyLight {
  /** 1 when the shell around the sun is broken, and at the black hole when it has given back its light. */
  sunFree: number;
  /** 1 normally, 2 when all the stars have come back. */
  starlight: number;
}

/** What the sky behind the menus looks like at this place. The star at the beacon burns again when the hole gives back. */
export const skyFor = (p: Pick<Profile, 'finished' | 'starsBack'>, sector: SectorId): SkyLight => ({
  sunFree: (sector === 'beacon' || sector === 'horizon' ? p.starsBack : p.finished) ? 1 : 0,
  starlight: p.starsBack ? 2 : 1,
});

export const buyShip = (p: Profile, id: ShipId): Partial<Profile> | null => {
  const { cost } = SHIPS[id];
  if (p.owned.includes(id) || p.salvage < cost) return null;
  return { salvage: p.salvage - cost, owned: [...p.owned, id], ship: id };
};

export const buyUpgrade = (p: Profile, id: UpgradeId): Partial<Profile> | null => {
  const level = p.upgrades[id] ?? 0;
  const cost = upgradeCost(id, level);
  if (level >= UPGRADES[id].max || p.salvage < cost) return null;
  return { salvage: p.salvage - cost, upgrades: { ...p.upgrades, [id]: level + 1 } };
};

/** Gives back everything that was spent on upgrades. */
export const refundUpgrades = (p: Profile): Partial<Profile> => {
  let back = 0;
  for (const id of UPGRADE_ORDER) for (let l = 0; l < (p.upgrades[id] ?? 0); l++) back += upgradeCost(id, l);
  return { salvage: p.salvage + back, upgrades: {} };
};

export const addScore = (scores: readonly ScoreEntry[], entry: ScoreEntry): { scores: ScoreEntry[]; place: number } => {
  const next = [...scores, entry].sort((a, b) => b.score - a.score || a.at - b.at).slice(0, MAX_SCORES);
  return { scores: next, place: next.indexOf(entry) };
};

export const mergeSector = (old: SectorRecord | undefined, run: SectorRecord): SectorRecord => ({
  cleared: (old?.cleared ?? false) || run.cleared,
  rank: run.cleared ? betterRank(old?.cleared ? old.rank : undefined, run.rank) : (old?.rank ?? 'D'),
  score: Math.max(old?.score ?? 0, run.score),
  time: run.cleared ? Math.min(old?.time || Infinity, run.time) : (old?.time ?? 0),
  difficulty:
    run.cleared && DIFFICULTY_ORDER.indexOf(run.difficulty) >= DIFFICULTY_ORDER.indexOf(old?.difficulty ?? 'cadet')
      ? run.difficulty
      : (old?.difficulty ?? run.difficulty),
});
