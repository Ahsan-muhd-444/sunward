import type { TwistId } from '@/sim/types';
import type { DifficultyDef } from './enemies';

type Part = 'hp' | 'damage' | 'shotSpeed' | 'fireRate' | 'rocks' | 'crowd' | 'warn' | 'drops' | 'score' | 'salvage';

export interface TwistDef {
  name: string;
  text: string;
  /** The values of the mode are multiplied with these. */
  change: Partial<Pick<DifficultyDef, Part>>;
}

/** The one rule that is different in the flight of the day. */
export const TWISTS: Record<TwistId, TwistDef> = {
  swarm: {
    name: 'Swarm',
    text: 'Bigger groups, but each ship breaks sooner.',
    change: { crowd: 1.5, hp: 0.65, score: 1.2 },
  },
  rain: { name: 'Meteor rain', text: 'Twice as many rocks, and they pay well.', change: { rocks: 2, salvage: 1.5 } },
  feast: { name: 'Feast', text: 'Gifts everywhere, for you and for your score.', change: { drops: 2, score: 1.3 } },
  glass: {
    name: 'Glass guns',
    text: 'Everything breaks fast. So do you.',
    change: { hp: 0.5, damage: 1.6, score: 1.4 },
  },
  slow: {
    name: 'Thick air',
    text: 'Slow shots, and a lot more of them.',
    change: { shotSpeed: 0.7, fireRate: 1.6, score: 1.2 },
  },
};

export const TWIST_ORDER = Object.keys(TWISTS) as TwistId[];

export const twisted = (mode: DifficultyDef, id?: TwistId): DifficultyDef => {
  if (!id) return mode;
  const out = { ...mode };
  for (const [key, by] of Object.entries(TWISTS[id].change) as [Part, number][]) out[key] *= by;
  return out;
};
