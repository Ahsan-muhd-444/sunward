import { OPENS } from '@/content/powers';
import { SECTOR_ORDER } from '@/content/sectors';
import type { DifficultyId, SectorId, ShipId, Unlocked, WeaponId } from '@/sim/types';
import type { World } from '@/sim/world';
import { ACHIEVEMENT, type AchievementId, type FlightWatcher } from './achievements';
import { addScore, endlessOpen, mergeSector, type Profile } from './profile';
import { RANK_BONUS, rankRun, type RankResult } from './rank';

/** Salvage for clearing a sector for the first time. */
const FIRST_CLEAR = 250;

export type Unlock = SectorId | 'endless' | 'eclipse';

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
  /** Furthest wave in endless mode before this flight. */
  bestWave: number;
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
}

/** Where the way leads from a sector that was cleared. The star chart opens at that place. */
export const wayOn = (sector: SectorId): string =>
  sector === 'corona' ? 'Beyond the sun' : sector === 'horizon' ? 'Star chart' : 'Next sector';

/** Adds the outcome of a flight to the profile. Does not change its input. */
export const settle = (
  p: Profile,
  w: World,
  watcher: FlightWatcher,
  cleared: boolean,
  now: number,
): { profile: Profile; result: RunResult } => {
  const { stats, config } = w;
  const endless = config.mode === 'endless';
  const { sector, difficulty } = config;
  const score = w.score.points;
  const rank = cleared ? rankRun(stats, config.stats.hull, sector) : null;
  const first = cleared && !p.sectors[sector]?.cleared ? FIRST_CLEAR : 0;
  const bonus = rank ? Math.round(stats.salvage * RANK_BONUS[rank.rank]) : 0;
  const best = score > 0 && score > (endless ? p.endlessScore : (p.sectors[sector]?.score ?? 0));

  const next: Profile = { ...p, sectors: { ...p.sectors }, totals: { ...p.totals } };
  next.salvage += stats.salvage + bonus + first;
  const { totals } = next;
  totals.runs++;
  totals.kills += stats.kills;
  totals.mines += watcher.mines;
  totals.rocks += stats.rocks;
  totals.bosses += watcher.bosses;
  totals.deaths += stats.deaths;
  totals.grazes += stats.grazes;
  totals.salvage += stats.salvage + bonus + first;
  totals.time += w.time;

  if (endless) {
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
    if (cleared) next.road = { ...p.road, [sector]: [...w.taken] };
  }

  const unlocked: Unlock[] = [];
  if (first > 0) {
    const after = SECTOR_ORDER[SECTOR_ORDER.indexOf(sector) + 1];
    if (after) unlocked.push(after);
    if (!endlessOpen(p) && endlessOpen(next)) unlocked.push('endless');
  }
  next.finished ||= cleared && sector === 'corona';
  next.starsBack ||= cleared && sector === 'horizon';
  if (next.finished && !p.finished) unlocked.push('eclipse');
  const finale = next.finished !== p.finished || next.starsBack !== p.starsBack;

  let place = -1;
  if (score > 0 && (cleared || endless)) {
    const { ship } = config.stats;
    const added = addScore(p.scores, {
      score,
      mode: endless ? 'endless' : 'sector',
      sector,
      wave: w.waveIndex,
      rank: rank?.rank ?? null,
      ship,
      difficulty,
      at: now,
    });
    next.scores = added.scores;
    place = added.place;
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
      bestWave: p.endlessWave,
      rank,
      salvage: stats.salvage,
      bonus,
      first,
      best,
      place,
      unlocked,
      opened: first > 0 ? OPENS[sector] : null,
      finale,
    },
  };
};

/** Adds an achievement with its reward, or returns null when the player already has it. */
export const award = (p: Profile, id: AchievementId, now: number): Partial<Profile> | null =>
  p.achievements[id] === undefined
    ? { achievements: { ...p.achievements, [id]: now }, salvage: p.salvage + ACHIEVEMENT[id].reward }
    : null;
