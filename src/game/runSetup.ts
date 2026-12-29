import { LESSON_ORDER } from '@/content/lessons';
import { buildStats } from '@/content/ships';
import type { DifficultyId, RunConfig, SectorId, TwistId } from '@/sim/types';
import { resumeFor, type Profile } from './profile';
import { bringAlong, openFor } from './road';

export interface RunSetup {
  mode: 'sector' | 'endless';
  sector: SectorId;
  difficulty: DifficultyId;
  seed: number;
  /** Goes on from the last checkpoint. */
  again?: boolean;
  /** The flight of this day, with one rule that is different. It has no part in the story. */
  daily?: number;
  twist?: TwistId;
  /** Flies all lessons once more. */
  school?: boolean;
}

/** Everything the simulation has to know about the pilot and the ship. */
export const configFor = (setup: RunSetup, p: Profile): RunConfig => {
  const { mode, sector, difficulty, seed } = setup;
  const stats = buildStats(p.ship, p.upgrades, p.weapons[p.ship]);
  const config = { seed, mode, sector, difficulty, stats, known: p.met };
  // Endless is a road of its own. It starts with bare hands, but everything can hang in its gates.
  if (mode === 'endless') return config;
  if (setup.twist) return { ...config, cards: bringAlong(p, sector), open: openFor(p), tries: 0, twist: setup.twist };
  const open = sector === 'rime' ? LESSON_ORDER.filter((id) => !p.learned.includes(id)) : [];
  const from = setup.again ? resumeFor(p, sector, difficulty) : null;
  return {
    ...config,
    cards: bringAlong(p, sector),
    open: openFor(p),
    tries: p.losses[sector] ?? 0,
    lessons: setup.school ? LESSON_ORDER : open,
    ...(from && { from }),
    ...(sector === 'corona' && p.choices.twins === 'home' && { lent: true }),
    ...(sector === 'horizon' && p.choices.twins === 'home' && { friends: true }),
    ...(sector === 'horizon' && p.choices.nest === 'spare' && { truce: true }),
  };
};
