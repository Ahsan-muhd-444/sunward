import { DIFFICULTIES, DIFFICULTY_ORDER } from '@/content/enemies';
import { LESSON_ORDER } from '@/content/lessons';
import { OPENS } from '@/content/powers';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { THREAT_ORDER } from '@/content/threats';
import type { DifficultyId, RunStats, SectorId, ShipId, ThreatId, Unlocked, WeaponId } from '@/sim/types';
import type { World } from '@/sim/world';
import { ACHIEVEMENT, type AchievementId, type FlightWatcher } from './achievements';
import { addScore, endlessOpen, mergeSector, resumeFor, type Profile } from './profile';
import { medalsFor, pack, type Medals } from './medals';
import { RANK_BONUS, rankRun, type RankResult } from './rank';

/** Salvage for clearing a sector for the first time. */
const FIRST_CLEAR = 250;
/** After this many losses in a row the game offers an easier mode. It never changes anything by itself. */
const OFFER_AFTER = 2;
/** So many things that hit the ship are listed after a loss. */
const MOST_HITS = 3;

export type Unlock = SectorId | 'endless';

export interface RunResult {
  mode: 'sector' | 'endless';
  sector: SectorId;
  difficulty: DifficultyId;
  ship: ShipId;
  weapon: WeaponId;
  cleared: boolean;
  score: number;
  wave: number;
  time: number;
  kills: number;
  /** Part of the shots that hit something, 0..1. */
  accuracy: number;
  chain: number;
  grazes: number;
  /** Health of the boss that won, 0..1. Null when no boss was there. */
  bossLeft: number | null;
  /** Furthest wave before this flight, in Endless or in this level. */
  bestWave: number;
  /** The least that was left of the boss before this flight. Null when nobody has seen it yet. */
  bestLeft: number | null;
  /** What took the last ship, and what hit it how often, the killer first. */
  killer: ThreatId | null;
  hits: [ThreatId, number][];
  /** The stage from which the next try can go on. */
  checkpoint: number | null;
  /** Ships in the next try, and how many of them only come because this one was lost. */
  ships: number;
  reserve: number;
  /** A mode that is offered after some losses. */
  easier: DifficultyId | null;
  rank: RankResult | null;
  /** Salvage collected in flight, for the rank, and for clearing a sector for the first time. */
  salvage: number;
  bonus: number;
  first: number;
  best: boolean;
  /** Place in the top ten, starting at 0. -1 means it did not make the list. */
  place: number;
  unlocked: Unlock[];
  /** New weapons and powers on the road. Null when there are none. */
  opened: Unlocked | null;
  /** The shell has just been broken, or all the stars are back. A film follows, but only the first time. */
  finale: boolean;
  /** The flight of the day. */
  daily: boolean;
  /** Medals of this level in this mode after the flight, and what this flight has earned. */
  medals: Medals;
}

/** Where the way leads from a sector that was cleared. The star chart opens at that place. */
export const wayOn = (sector: SectorId): string =>
  sector === 'corona' ? 'Beyond the sun' : sector === 'horizon' ? 'Star chart' : 'Next sector';

/** How far a flight came, as one number: the wave, and after the last one also the part of the boss that is gone. */
const reachOf = (w: World): number =>
  w.boss ? SECTORS[w.config.sector].waves + 2 - w.boss.hp / w.boss.maxHp : w.waveIndex;

const bestBefore = (p: Profile, sector: SectorId): { bestWave: number; bestLeft: number | null } => {
  const reached = p.reached[sector] ?? 0;
  const { waves } = SECTORS[sector];
  return {
    bestWave: Math.min(waves, Math.floor(reached)),
    bestLeft: reached >= waves + 1 ? waves + 2 - reached : null,
  };
};

const whatHit = (w: World): [ThreatId, number][] => {
  const list = (Object.entries(w.hitBy) as [ThreatId, number][]).sort((a, b) => b[1] - a[1]);
  const killer = list.findIndex(([id]) => id === w.lastHit);
  if (killer > 0) list.unshift(...list.splice(killer, 1));
  return list.slice(0, MOST_HITS);
};

/** What this flight has added. The part before a checkpoint was paid when it was lost. */
const sinceCheckpoint = (w: World): RunStats => {
  const { stats, config } = w;
  const before = config.from?.stats;
  if (!before) return stats;
  const out = { ...stats };
  for (const key of ['kills', 'rocks', 'grazes', 'salvage'] as const) out[key] = Math.max(0, stats[key] - before[key]);
  out.deaths = Math.max(0, stats.deaths - config.from!.deaths);
  return out;
};

/** Adds the outcome of a flight to the profile. Does not change its input. */
export const settle = (
  p: Profile,
  w: World,
  watcher: FlightWatcher,
  cleared: boolean,
  now: number,
  /** The date, if it was the flight of the day. */
  daily = 0,
): { profile: Profile; result: RunResult } => {
  const { stats, config } = w;
  const added = sinceCheckpoint(w);
  const endless = config.mode === 'endless';
  const { sector, difficulty } = config;
  const score = w.score.points;
  const rank = cleared ? rankRun(stats, config.stats.hull, sector) : null;
  const first = !daily && cleared && !p.sectors[sector]?.cleared ? FIRST_CLEAR : 0;
  const bonus = rank ? Math.round(stats.salvage * RANK_BONUS[rank.rank]) : 0;
  const today = p.daily.day === daily ? p.daily.score : 0;
  const best = score > 0 && score > (daily ? today : endless ? p.endlessScore : (p.sectors[sector]?.score ?? 0));

  const next: Profile = { ...p, sectors: { ...p.sectors }, totals: { ...p.totals } };
  next.salvage += added.salvage + bonus + first;
  next.met = THREAT_ORDER.filter((id) => w.known.has(id) || p.met.includes(id));
  const { totals } = next;
  totals.runs++;
  totals.kills += added.kills;
  totals.mines += watcher.mines;
  totals.rocks += added.rocks;
  totals.bosses += watcher.bosses;
  totals.deaths += added.deaths;
  totals.grazes += added.grazes;
  totals.salvage += added.salvage + bonus + first;
  totals.time += w.time;

  const won = cleared && !endless && !daily ? pack(medalsFor(sector, stats)) : 0;
  if (daily) next.daily = { day: daily, score: Math.max(today, score) };
  else if (endless) {
    next.endlessWave = Math.max(p.endlessWave, w.waveIndex);
    next.endlessScore = Math.max(p.endlessScore, score);
  } else {
    next.sectors[sector] = mergeSector(p.sectors[sector], {
      cleared,
      rank: rank?.rank ?? 'D',
      score,
      time: stats.time,
      difficulty,
    });
    next.losses = { ...p.losses };
    next.reached = { ...p.reached };
    if (cleared) {
      next.road = { ...p.road, [sector]: [...w.taken] };
      delete next.losses[sector];
      delete next.reached[sector];
      next.checkpoints = { ...p.checkpoints };
      delete next.checkpoints[sector];
      next.learned = [...LESSON_ORDER];
      const before = p.medals[sector];
      next.medals = { ...p.medals, [sector]: { ...before, [difficulty]: (before?.[difficulty] ?? 0) | won } };
    } else {
      // Whoever leaves has not lost.
      if (w.phase === 'over') next.losses[sector] = (p.losses[sector] ?? 0) + 1;
      next.reached[sector] = Math.max(p.reached[sector] ?? 0, reachOf(w));
    }
  }
  const lost = next.losses[sector] ?? 0;
  const reserve = endless || daily || cleared ? 0 : Math.min(DIFFICULTIES[difficulty].reserves, lost);
  const mode = DIFFICULTY_ORDER.indexOf(difficulty);

  const unlocked: Unlock[] = [];
  if (first > 0) {
    const after = SECTOR_ORDER[SECTOR_ORDER.indexOf(sector) + 1];
    if (after) unlocked.push(after);
    if (!endlessOpen(p) && endlessOpen(next)) unlocked.push('endless');
  }
  next.finished ||= !daily && cleared && sector === 'corona';
  next.starsBack ||= !daily && cleared && sector === 'horizon';
  const finale = next.finished !== p.finished || next.starsBack !== p.starsBack;

  let place = -1;
  if (score > 0 && (cleared || endless)) {
    const { ship } = config.stats;
    const list = addScore(p.scores, {
      score,
      mode: endless ? 'endless' : 'sector',
      sector,
      wave: w.waveIndex,
      rank: rank?.rank ?? null,
      ship,
      difficulty,
      at: now,
    });
    next.scores = list.scores;
    place = list.place;
  }

  return {
    profile: next,
    result: {
      mode: endless ? 'endless' : 'sector',
      sector,
      difficulty,
      ship: config.stats.ship,
      weapon: w.player.weapon,
      cleared,
      score,
      wave: w.waveIndex,
      time: stats.time,
      kills: stats.kills,
      accuracy: stats.shots > 0 ? stats.hits / stats.shots : 0,
      chain: stats.bestMultiplier,
      grazes: stats.grazes,
      bossLeft: w.boss ? w.boss.hp / w.boss.maxHp : null,
      ...(endless ? { bestWave: p.endlessWave, bestLeft: null } : bestBefore(p, sector)),
      killer: w.lastHit,
      hits: whatHit(w),
      checkpoint: endless || daily ? null : (resumeFor(next, sector, difficulty)?.stage ?? null),
      ships: config.stats.lives + reserve,
      reserve,
      easier: !endless && !daily && !cleared && lost >= OFFER_AFTER && mode > 0 ? DIFFICULTY_ORDER[mode - 1]! : null,
      rank,
      salvage: added.salvage,
      bonus,
      first,
      best,
      place,
      unlocked,
      opened: first > 0 ? OPENS[sector] : null,
      finale,
      daily: daily > 0,
      medals: next.medals[sector]?.[difficulty] ?? 0,
    },
  };
};

/** Adds an achievement with its reward, or returns null when the player already has it. */
export const award = (p: Profile, id: AchievementId, now: number): Partial<Profile> | null =>
  p.achievements[id] === undefined
    ? { achievements: { ...p.achievements, [id]: now }, salvage: p.salvage + ACHIEVEMENT[id].reward }
    : null;
