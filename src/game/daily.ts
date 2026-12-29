import { SECTOR_ORDER } from '@/content/sectors';
import { TWIST_ORDER } from '@/content/twists';
import type { SectorId, TwistId } from '@/sim/types';
import type { Profile } from './profile';

export interface DailyFlight {
  /** The date as one number, 20270109 is the ninth of January 2027. */
  day: number;
  sector: SectorId;
  twist: TwistId;
  seed: number;
}

export const dayOf = (d: Date): number => d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();

/** Days since 1970, so that two days in a row always have numbers in a row. */
const count = (day: number): number =>
  Math.round(Date.UTC(Math.floor(day / 10_000), (Math.floor(day / 100) % 100) - 1, day % 100) / 86_400_000);

/**
 * One flight for everybody, and another one tomorrow. It only goes to places the pilot has won, and a day that was
 * missed is just a day: nothing is counted and nothing is lost.
 */
export const dailyFor = (p: Pick<Profile, 'sectors'>, day: number): DailyFlight | null => {
  const open = SECTOR_ORDER.filter((id) => p.sectors[id]?.cleared);
  if (open.length === 0) return null;
  const n = count(day);
  // Steps of three visit all ten sectors before one of them comes back.
  const step = open.length % 3 === 0 ? 1 : 3;
  return {
    day,
    sector: open[(n * step) % open.length]!,
    twist: TWIST_ORDER[(n + Math.floor(n / TWIST_ORDER.length)) % TWIST_ORDER.length]!,
    seed: day,
  };
};
