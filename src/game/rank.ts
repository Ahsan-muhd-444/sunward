import { clamp01 } from '@/core/math';
import { SECTOR_ORDER } from '@/content/sectors';
import type { RunStats, SectorId } from '@/sim/types';

export type Rank = 'S' | 'A' | 'B' | 'C' | 'D';
export const RANKS: readonly Rank[] = ['D', 'C', 'B', 'A', 'S'];

/** Extra salvage for flying well. */
export const RANK_BONUS: Record<Rank, number> = { S: 0.5, A: 0.3, B: 0.15, C: 0.05, D: 0 };

export interface RankLine {
  id: 'kills' | 'hull' | 'chain' | 'aim' | 'graze';
  name: string;
  value: string;
  /** 0..1 how much of the points for this line were earned. */
  part: number;
  max: number;
}

export interface RankResult {
  rank: Rank;
  points: number;
  lines: RankLine[];
}

const LIMITS: readonly [Rank, number][] = [
  ['S', 92],
  ['A', 80],
  ['B', 64],
  ['C', 45],
];

/**
 * Turns the numbers of a run into a rank. `hull` is the full hull of the ship that was flown.
 * Nobody gets through the last sectors without a scratch. So the harder a sector is, the less a hit and a lost ship cost.
 */
export const rankRun = (stats: RunStats, hull: number, sector: SectorId = SECTOR_ORDER[0]!): RankResult => {
  const patience = 1 + 0.25 * Math.max(0, SECTOR_ORDER.indexOf(sector));
  const kills = stats.spawned > 0 ? stats.kills / stats.spawned : 1;
  const aim = stats.shots > 0 ? stats.hits / stats.shots : 0;
  const lost = stats.hullDamage / hull;
  const lines: RankLine[] = [
    {
      id: 'kills',
      name: 'Enemies destroyed',
      value: `${stats.kills} / ${stats.spawned}`,
      part: clamp01((kills - 0.4) / 0.55),
      max: 38,
    },
    {
      id: 'hull',
      name: 'Hull damage',
      value: stats.hullDamage < 1 ? 'None' : `${Math.round(lost * 100)}%`,
      part: clamp01(1 - lost / (1.4 * patience)),
      max: 27,
    },
    {
      id: 'chain',
      name: 'Best chain',
      value: `x${stats.bestMultiplier}`,
      part: (stats.bestMultiplier - 1) / 7,
      max: 15,
    },
    { id: 'aim', name: 'Accuracy', value: `${Math.round(aim * 100)}%`, part: clamp01(aim / 0.42), max: 10 },
    { id: 'graze', name: 'Near misses', value: String(stats.grazes), part: clamp01(stats.grazes / 22), max: 10 },
  ];
  const points = lines.reduce((sum, l) => sum + l.part * l.max, 0) - (stats.deaths * 10) / patience;
  // A lost ship can never be a perfect run.
  const limit = LIMITS.find(([r, min]) => points >= min && !(r === 'S' && stats.deaths > 0));
  return { rank: limit?.[0] ?? 'D', points: Math.max(0, Math.round(points)), lines };
};

export const betterRank = (a: Rank | undefined, b: Rank): Rank => (a && RANKS.indexOf(a) >= RANKS.indexOf(b) ? a : b);
