import { DIFFICULTY_ORDER } from '@/content/enemies';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import {
  SHIP_ORDER,
  SHIPS,
  UPGRADE_ORDER,
  UPGRADES,
  upgradeCost,
  type UpgradeId,
  type UpgradeLevels,
} from '@/content/ships';
import { LESSON_ORDER } from '@/content/lessons';
import { CHOICES, type ChoiceId } from '@/content/story';
import { THREAT_ORDER } from '@/content/threats';
import { WEAPON_ORDER } from '@/content/weapons';
import type {
  Checkpoint,
  DifficultyId,
  GameMode,
  LessonId,
  RunStats,
  SectorId,
  ShipId,
  ThreatId,
  WeaponId,
} from '@/sim/types';
import { ACHIEVEMENTS, type AchievementId } from './achievements';
import { betterRank, RANKS, type Rank } from './rank';
import { openFor, readCard, readRoad, type Road } from './road';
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

/** Where a lost flight goes on, even if the browser was closed in between. */
export interface Resume {
  /** The mode it was flown in. It can go on in the same one or an easier one. */
  difficulty: DifficultyId;
  from: Checkpoint;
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
  /** What the pilot has learned in the flight school of the first level. */
  learned: LessonId[];
  /** Dangers the pilot has met. Everything else gets a name card when it comes. */
  met: ThreatId[];
  /** Flights lost in a row in each level. */
  losses: Partial<Record<SectorId, number>>;
  /** The furthest place in each level that is not won yet: the wave, and after the last one the part of the boss. */
  reached: Partial<Record<SectorId, number>>;
  checkpoints: Partial<Record<SectorId, Resume>>;
  /** What the pilot decided in the story. */
  choices: Choices;
  /** Medals of each level in each mode, see medals.ts. */
  medals: Partial<Record<SectorId, Partial<Record<DifficultyId, number>>>>;
  /** The best score in the flight of one day. */
  daily: { day: number; score: number };
}

export type Choices = Partial<Record<ChoiceId, string>>;

export const MAX_SCORES = 10;

/** What the modes were called in versions 1 and 2, when there were four of them. */
const FORMER_NAMES: Record<string, DifficultyId> = { cadet: 'easy', pilot: 'medium', ace: 'hard', eclipse: 'hard' };

const readDifficulty = (raw: unknown): DifficultyId =>
  FORMER_NAMES[String(raw)] ?? oneOf(raw, DIFFICULTY_ORDER, 'medium');

export const newProfile = (): Profile => ({
  salvage: 0,
  ship: 'kestrel',
  weapons: { kestrel: SHIPS.kestrel.weapon, mistral: SHIPS.mistral.weapon, bastion: SHIPS.bastion.weapon },
  owned: ['kestrel'],
  upgrades: {},
  difficulty: 'medium',
  sectors: {},
  road: {},
  endlessWave: 0,
  endlessScore: 0,
  finished: false,
  starsBack: false,
  scores: [],
  achievements: {},
  totals: { runs: 0, kills: 0, mines: 0, rocks: 0, bosses: 0, deaths: 0, grazes: 0, salvage: 0, time: 0 },
  learned: [],
  met: [],
  losses: {},
  reached: {},
  checkpoints: {},
  choices: {},
  medals: {},
  daily: { day: 0, score: 0 },
});

const readNumbers = <T extends string>(raw: unknown, keys: readonly T[], hi = 1e9): Partial<Record<T, number>> => {
  const out: Partial<Record<T, number>> = {};
  if (isRecord(raw)) for (const key of keys) if (num(raw[key], 0, 0, hi) > 0) out[key] = num(raw[key], 0, 0, hi);
  return out;
};

const NO_STATS: RunStats = {
  time: 0,
  shots: 0,
  hits: 0,
  kills: 0,
  spawned: 0,
  rocks: 0,
  grazes: 0,
  pickups: 0,
  salvage: 0,
  hullDamage: 0,
  shieldDamage: 0,
  deaths: 0,
  novas: 0,
  overdrives: 0,
  bestMultiplier: 1,
  bossTime: 0,
};

const readResume = (raw: unknown): Resume | null => {
  if (!isRecord(raw) || !isRecord(raw.from)) return null;
  const { from } = raw;
  const weapon = WEAPON_ORDER.find((id) => id === from.weapon);
  if (!weapon || ![1, 2, 3, 4].includes(from.stage as number)) return null;
  const old = isRecord(from.stats) ? from.stats : {};
  const stats = { ...NO_STATS };
  for (const key of Object.keys(stats) as (keyof RunStats)[]) stats[key] = num(old[key], stats[key]);
  return {
    difficulty: readDifficulty(raw.difficulty),
    from: {
      stage: from.stage as number,
      weapon,
      level: Math.floor(num(from.level, 1, 1, 6)),
      missiles: Math.floor(num(from.missiles, 0, 0, 3)),
      overdrive: num(from.overdrive, 0, 0, 1),
      taken: Array.isArray(from.taken) ? from.taken.map(readCard).filter((c) => c !== null) : [],
      points: Math.floor(num(from.points, 0)),
      stats,
      hitBy: readNumbers(from.hitBy, THREAT_ORDER),
      deaths: Math.floor(num(from.deaths, 0)),
    },
  };
};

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
  p.difficulty = readDifficulty(raw.difficulty);
  if (isRecord(raw.sectors)) {
    for (const id of SECTOR_ORDER) {
      const r = raw.sectors[id];
      if (!isRecord(r)) continue;
      p.sectors[id] = {
        cleared: r.cleared === true,
        rank: oneOf(r.rank, RANKS, 'D'),
        score: Math.floor(num(r.score, 0)),
        time: num(r.time, 0),
        difficulty: readDifficulty(r.difficulty),
      };
    }
  }
  p.road = readRoad(raw.road);
  // Before version 3 nobody kept a list. Whoever has won a level knows everything that lives there.
  p.met = Array.isArray(raw.met)
    ? THREAT_ORDER.filter((id) => (raw.met as unknown[]).includes(id))
    : SECTOR_ORDER.flatMap((id) => (p.sectors[id]?.cleared ? SECTORS[id].fresh : []));
  // The first versions had only five short hints. Whoever has not won the first level yet goes to the new school.
  if (Array.isArray(raw.learned)) p.learned = LESSON_ORDER.filter((id) => (raw.learned as unknown[]).includes(id));
  else if (p.sectors.rime?.cleared) p.learned = [...LESSON_ORDER];
  p.losses = readNumbers(raw.losses, SECTOR_ORDER);
  p.reached = readNumbers(raw.reached, SECTOR_ORDER);
  if (isRecord(raw.checkpoints))
    for (const id of SECTOR_ORDER) {
      const resume = readResume(raw.checkpoints[id]);
      if (resume) p.checkpoints[id] = resume;
    }
  for (const id of SECTOR_ORDER) {
    // Before version 3 there were none, but whoever has won a level has earned the first one.
    const { cleared, difficulty } = p.sectors[id] ?? {};
    const list = isRecord(raw.medals) ? readNumbers(raw.medals[id], DIFFICULTY_ORDER, 7) : {};
    if (Object.keys(list).length > 0) p.medals[id] = list;
    else if (cleared && !isRecord(raw.medals)) p.medals[id] = { [difficulty!]: 1 };
  }
  if (isRecord(raw.daily)) p.daily = { day: num(raw.daily.day, 0), score: Math.floor(num(raw.daily.score, 0)) };
  if (isRecord(raw.choices))
    for (const id of Object.keys(CHOICES) as ChoiceId[]) {
      const option = CHOICES[id].options.find((o) => o.id === (raw.choices as Record<string, unknown>)[id]);
      if (option) p.choices[id] = option.id;
    }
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
        difficulty: readDifficulty(s.difficulty),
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

/**
 * With version 3 everybody starts at level 1 again, because the levels, the modes and the story are new.
 * Another name for the save is all it takes. The old save stays in the browser, and nobody reads it.
 */
export const SAVE = 'profile-3';

export const profile = new Store<Profile>(readProfile(load(SAVE)));
profile.subscribe(() => save(SAVE, profile.get()));

// ---------------------------------------------------------------- rules around the profile

/** A sector opens when the one before it has been cleared. */
export const sectorOpen = (p: Profile, id: SectorId): boolean => {
  const i = SECTOR_ORDER.indexOf(id);
  return i === 0 || p.sectors[SECTOR_ORDER[i - 1]!]?.cleared === true;
};

/** The checkpoint from which a level can go on, if there is one. */
export const resumeFor = (p: Profile, sector: SectorId, difficulty = p.difficulty): Checkpoint | null => {
  const resume = p.checkpoints[sector];
  if (!resume) return null;
  return DIFFICULTY_ORDER.indexOf(difficulty) <= DIFFICULTY_ORDER.indexOf(resume.difficulty) ? resume.from : null;
};

/** A new checkpoint only takes the place of one that is not as far. */
export const keepCheckpoint = (
  p: Profile,
  sector: SectorId,
  difficulty: DifficultyId,
  from: Checkpoint,
): Partial<Profile> => {
  const before = resumeFor(p, sector, difficulty);
  if (before && before.stage > from.stage) return {};
  return { checkpoints: { ...p.checkpoints, [sector]: { difficulty, from } } };
};

/** What the hull plates of the nest are worth. */
export const NEST_SALVAGE = 400;

/** Decides something in the story, once. */
export const choose = (p: Profile, id: ChoiceId, option: string): Partial<Profile> => {
  if (p.choices[id]) return {};
  return {
    choices: { ...p.choices, [id]: option },
    ...(option === 'burn' && { salvage: p.salvage + NEST_SALVAGE }),
  };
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
    run.cleared && DIFFICULTY_ORDER.indexOf(run.difficulty) >= DIFFICULTY_ORDER.indexOf(old?.difficulty ?? 'easy')
      ? run.difficulty
      : (old?.difficulty ?? run.difficulty),
});
