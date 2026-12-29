import { DIFFICULTIES, DIFFICULTY_ORDER } from '@/content/enemies';
import { GOALS } from '@/content/goals';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import type { DifficultyId, RunStats, SectorId } from '@/sim/types';
import { nextSector, type Profile } from './profile';

/** Three medals in one number: 1 for the win, 2 for losing no ship, 4 for the goal of the level. */
export type Medals = number;
export const ALL_MEDALS: Medals = 7;

export const medalsFor = (sector: SectorId, s: RunStats): [win: boolean, whole: boolean, goal: boolean] => [
  true,
  s.deaths === 0,
  GOALS[sector].met(s),
];

export const pack = (m: readonly boolean[]): Medals => m.reduce((sum, on, i) => sum + (on ? 1 << i : 0), 0);
export const has = (m: Medals, i: number): boolean => (m & (1 << i)) !== 0;
const size = (m: Medals): number => [0, 1, 2].filter((i) => has(m, i)).length;

/** How many medals somebody has, in one mode or in all of them. */
export const medalCount = (p: Pick<Profile, 'medals'>, mode?: DifficultyId): number =>
  SECTOR_ORDER.reduce(
    (sum, id) => sum + (mode ? [mode] : DIFFICULTY_ORDER).reduce((n, d) => n + size(p.medals[id]?.[d] ?? 0), 0),
    0,
  );

/** The next thing that is within reach, in a few words for the title screen. */
export const nextGoal = (p: Profile): string => {
  if (!p.starsBack) {
    const { name, waves, bossName, id } = SECTORS[nextSector(p)];
    const reached = p.reached[id] ?? 0;
    if (reached >= waves + 1) return `${bossName} had ${Math.max(1, Math.round((waves + 2 - reached) * 100))}% left`;
    return reached >= 2 ? `${name}, best wave ${Math.floor(Math.min(waves, reached))}` : name;
  }
  const most = SECTOR_ORDER.length * 3;
  const from = DIFFICULTY_ORDER.indexOf(p.difficulty);
  const mode = [...DIFFICULTY_ORDER.slice(from), ...DIFFICULTY_ORDER.slice(0, from)].find(
    (d) => medalCount(p, d) < most,
  );
  return mode ? `${most - medalCount(p, mode)} medals left on ${DIFFICULTIES[mode].name}` : 'Every medal is yours';
};
