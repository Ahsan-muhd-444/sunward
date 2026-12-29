import type { SectorId } from '@/sim/types';
import type { Profile } from './profile';
import type { RunResult } from './results';

/** The letter that arrives after a flight. Only the first win brings one. */
export const letterAfter = (r: Pick<RunResult, 'sector' | 'first'>): SectorId | null => (r.first > 0 ? r.sector : null);

/** Whoever has won a level can read its letter again. */
export const letterToRead = (p: Pick<Profile, 'sectors'>, sector: SectorId): boolean =>
  p.sectors[sector]?.cleared === true;
