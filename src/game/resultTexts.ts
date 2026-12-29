import { SECTORS } from '@/content/sectors';
import { BRIEFINGS } from '@/content/story';
import type { SectorId } from '@/sim/types';
import type { RunResult } from './results';

/** The two flights that end with a film. */
const WON: Partial<Record<SectorId, string>> = { corona: 'The sun is free', horizon: 'The stars are back' };
/** With so little left, the next try may already be the one. */
const VERY_CLOSE = 0.1;

const percent = (part: number): string => `${Math.max(1, Math.round(part * 100))}%`;

export const headline = (r: RunResult): string => {
  if (r.mode === 'endless') return `Wave ${r.wave}`;
  if (r.daily) return r.cleared ? 'Today is yours' : 'Shot down';
  return r.cleared ? (WON[r.sector] ?? `${SECTORS[r.sector].name} is free`) : 'Shot down';
};

const boss = (r: RunResult, left: number): string => {
  const fight = `${SECTORS[r.sector].bossName} had ${percent(left)} left.`;
  if (left <= VERY_CLOSE) return `${fight} That was very close.`;
  if (r.bestLeft === null) return fight;
  return left < r.bestLeft
    ? `${fight} That is your best try, before it was ${percent(r.bestLeft)}.`
    : `${fight} Your best try got it down to ${percent(r.bestLeft)}.`;
};

const way = (r: RunResult): string => {
  const { waves, bossName } = SECTORS[r.sector];
  const wave = Math.max(1, r.wave);
  const here = `You made it to wave ${wave} of ${waves}`;
  if (r.bestLeft !== null) return `${here}. Your best try got ${bossName} down to ${percent(r.bestLeft)}.`;
  if (r.wave >= waves) return `${here}. ${bossName} ${bossName.includes(' and ') ? 'were' : 'was'} next.`;
  if (r.bestWave === 0) return `${here}.`;
  if (r.bestWave === wave) return `${here}, as far as last time.`;
  return r.bestWave < wave ? `${here}, further than ever before.` : `${here}. Your best is wave ${r.bestWave}.`;
};

/** One or two sentences below the headline: what has changed, or how close it was. */
export const story = (r: RunResult): string => {
  if (r.mode === 'endless')
    return r.best
      ? 'Further than ever before. Halden wrote the number on the wall.'
      : 'The light held for a while. It will hold longer next time.';
  if (r.daily && r.cleared)
    return r.best
      ? 'Your best score for this day. Tomorrow there is another flight.'
      : 'Won again. Your best score for this day still stands.';
  if (r.cleared) return BRIEFINGS[r.sector].after;
  return r.bossLeft === null ? way(r) : boss(r, r.bossLeft);
};

/** The place of a checkpoint, for buttons and menus. */
export const checkpointName = (sector: SectorId, stage: number): string =>
  stage > SECTORS[sector].gates.length ? 'the boss' : `gate ${stage}`;

/** The button that leads to the next try. */
export const goOn = (r: RunResult): string => {
  if (r.mode === 'endless') return 'Fly again';
  return r.checkpoint === null ? 'Try again' : `Go on from ${checkpointName(r.sector, r.checkpoint)}`;
};
