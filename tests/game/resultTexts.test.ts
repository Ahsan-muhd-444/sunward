import { describe, expect, it } from 'vitest';
import { SECTORS } from '@/content/sectors';
import type { RunResult } from '@/game/results';
import { goOn, headline, story } from '@/game/resultTexts';

const BASE: RunResult = {
  mode: 'sector',
  sector: 'rime',
  difficulty: 'medium',
  ship: 'kestrel',
  weapon: 'pulse',
  cleared: false,
  score: 100,
  wave: 4,
  time: 60,
  kills: 1,
  accuracy: 0.5,
  chain: 1,
  grazes: 0,
  bossLeft: null,
  bestWave: 0,
  bestLeft: null,
  killer: 'rock',
  hits: [['rock', 1]],
  checkpoint: null,
  ships: 4,
  reserve: 1,
  easier: null,
  rank: null,
  salvage: 10,
  bonus: 0,
  first: 0,
  best: false,
  place: -1,
  unlocked: [],
  opened: null,
  finale: false,
  daily: false,
  medals: 3,
};
const said = (o: Partial<RunResult>): string => story({ ...BASE, ...o });

describe('what the results say after a loss', () => {
  it('how far it was', () => {
    expect(headline(BASE)).toBe('Shot down');
    expect(said({})).toBe('You made it to wave 4 of 8.');
    expect(said({ wave: 0 })).toBe('You made it to wave 1 of 8.');
    expect(said({ wave: 8 })).toBe('You made it to wave 8 of 8. Harrow was next.');
  });

  it('and whether it was further than ever before', () => {
    expect(said({ bestWave: 3 })).toBe('You made it to wave 4 of 8, further than ever before.');
    expect(said({ bestWave: 4 })).toBe('You made it to wave 4 of 8, as far as last time.');
    expect(said({ bestWave: 6 })).toBe('You made it to wave 4 of 8. Your best is wave 6.');
    expect(said({ bestWave: 8, bestLeft: 0.4 })).toBe(
      'You made it to wave 4 of 8. Your best try got Harrow down to 40%.',
    );
  });

  it('how little of the boss was left, and that never says zero', () => {
    const boss = (bossLeft: number, bestLeft: number | null = null): string =>
      said({ wave: 8, bestWave: 8, bossLeft, bestLeft });
    expect(boss(0.62)).toBe('Harrow had 62% left.');
    expect(boss(0.62, 0.8)).toBe('Harrow had 62% left. That is your best try, before it was 80%.');
    expect(boss(0.62, 0.3)).toBe('Harrow had 62% left. Your best try got it down to 30%.');
    expect(boss(0.001)).toBe('Harrow had 1% left. That was very close.');
    expect(boss(0.08, 0.3)).toBe('Harrow had 8% left. That was very close.');
  });

  it('two bosses at once are two', () => {
    const { bossName } = SECTORS.cinder;
    expect(said({ sector: 'cinder', wave: 10, bossLeft: 0.5 })).toBe(`${bossName} had 50% left.`);
    expect(said({ sector: 'cinder', wave: 10 })).toBe(`You made it to wave 10 of 10. ${bossName} were next.`);
  });

  it('the button says where the next try begins', () => {
    expect(goOn({ ...BASE })).toBe('Try again');
    expect(goOn({ ...BASE, checkpoint: 2 })).toBe('Go on from gate 2');
    expect(goOn({ ...BASE, checkpoint: 4 })).toBe('Go on from the boss');
    expect(goOn({ ...BASE, mode: 'endless' })).toBe('Fly again');
  });

  it('Endless counts waves', () => {
    expect(headline({ ...BASE, mode: 'endless', wave: 12 })).toBe('Wave 12');
    expect(said({ mode: 'endless', wave: 12, bestWave: 9, best: true })).toMatch(/Further than ever before/);
  });
});
