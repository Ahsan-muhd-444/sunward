import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, DIFFICULTY_ORDER } from '@/content/enemies';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { idleInput } from '@/sim/bot';
import { SCORE_FOR_LIFE } from '@/sim/config';
import type { DifficultyId } from '@/sim/types';
import type { World } from '@/sim/world';
import { makeRun, steps } from '../helpers';

const safe = (w: World): ReturnType<typeof idleInput> => {
  w.player.invuln = 1;
  return { ...idleInput(), pick: w.offer ? 1 : 0 };
};

/** Flies on without ever being hit, until `there` says so. */
const flyTo = (w: World, there: (w: World) => boolean): World => {
  for (let i = 0; i < 9000 && !there(w); i++) steps(w, 0.1, safe);
  expect(there(w)).toBe(true);
  return w;
};

describe('a flight goes on where it was lost', () => {
  it('every sector has four stages between its gates, and a boss after them', () => {
    for (const id of SECTOR_ORDER) expect(SECTORS[id].stages).toHaveLength(4);
  });

  it('the star chart and the results know behind which waves the gates stand', () => {
    const from = flyTo(makeRun({ difficulty: 'easy' }), (x) => x.checkpoint?.stage === 1).checkpoint!;
    for (const sector of SECTOR_ORDER) {
      expect(SECTORS[sector].gates).toHaveLength(3);
      for (const stage of [1, 2, 3]) {
        const w = flyTo(
          makeRun({ sector, difficulty: 'easy', from: { ...from, stage } }),
          (x) => x.waveIndex > SECTORS[sector].gates[stage - 1]!,
        );
        expect(w.waveIndex, `${sector} ${stage}`).toBe(SECTORS[sector].gates[stage - 1]! + 1);
      }
    }
  });

  it('knows from the first moment how many waves are behind it', () => {
    const from = flyTo(makeRun({ difficulty: 'easy' }), (x) => x.checkpoint?.stage === 1).checkpoint!;
    const waves = [1, 2, 3, 4].map((stage) => {
      const w = makeRun({ sector: 'foundry', difficulty: 'easy', from: { ...from, stage } });
      return [w.waveIndex, w.waveTotal];
    });
    expect(waves).toEqual([
      [2, 10],
      [4, 10],
      [7, 10],
      [10, 10],
    ]);
  });

  it.each(DIFFICULTY_ORDER)('on %s only at certain places', (difficulty) => {
    const w = makeRun({ difficulty });
    const seen: number[] = [];
    flyTo(w, (x) => {
      const stage = x.checkpoint?.stage;
      if (stage !== undefined && !seen.includes(stage)) seen.push(stage);
      return x.boss !== null;
    });
    expect(seen).toEqual([...DIFFICULTIES[difficulty].saves]);
  });

  it('the harder the mode, the fewer of them, and always one before the boss', () => {
    const [easy, medium, hard] = DIFFICULTY_ORDER.map((id) => DIFFICULTIES[id].saves);
    expect(easy!.length).toBeGreaterThan(medium!.length);
    expect(medium!.length).toBeGreaterThan(hard!.length);
    for (const id of DIFFICULTY_ORDER) expect(DIFFICULTIES[id].saves.at(-1)).toBe(4);
  });

  it('with the plane, the points and the powers from there', () => {
    const w = flyTo(makeRun({ difficulty: 'easy' }), (x) => x.checkpoint?.stage === 2);
    Object.assign(w.player, { level: 4, missiles: 2, weapon: 'arc' });
    w.score.points = 4321;
    flyTo(w, (x) => x.checkpoint?.stage === 3);
    const from = w.checkpoint!;
    w.score.points = 99_999;
    w.player.level = 1;
    w.stats.deaths = 2;

    const again = makeRun({ difficulty: 'easy', seed: 9, from });
    expect(again.player).toMatchObject({ weapon: 'arc', missiles: 2, lives: again.config.stats.lives });
    expect(again.player.level).toBeGreaterThanOrEqual(4);
    expect(again.player.nova).toBeGreaterThanOrEqual(2);
    expect(again.taken).toEqual(from.taken);
    expect(again.taken).toHaveLength(3);
    expect(again.score.points).toBeGreaterThanOrEqual(4321);
    expect(again.score.points).toBeLessThan(99_999);
    // The first wave is one of the last stage, not of the first.
    flyTo(again, (x) => x.waveIndex > 0);
    expect(again.waveIndex).toBeGreaterThan(5);
    flyTo(again, (x) => x.boss !== null);
    expect(again.taken).toHaveLength(3);
  });

  it('right before the boss it starts with the boss', () => {
    const w = flyTo(makeRun({ difficulty: 'hard' }), (x) => x.checkpoint?.stage === 4);
    const again = makeRun({ difficulty: 'hard', from: w.checkpoint! });
    steps(again, 9, safe);
    expect(again.boss?.kind).toBe(SECTORS.rime.boss);
    expect(again.offer).toBeNull();
  });

  it('what was lost before counts as lost, so nobody can win a perfect flight this way', () => {
    const w = flyTo(makeRun({ difficulty: 'hard' }), (x) => x.checkpoint?.stage === 4);
    w.stats.deaths = 3;
    const again = makeRun({ difficulty: 'hard', from: { ...w.checkpoint!, deaths: w.stats.deaths } });
    expect(again.stats.deaths).toBe(3);
  });

  it('the extra ships that the points have earned are there again', () => {
    const w = flyTo(makeRun({ difficulty: 'hard' }), (x) => x.checkpoint?.stage === 4);
    const ships = (points: number): number =>
      makeRun({ difficulty: 'hard', from: { ...w.checkpoint!, points } }).player.lives;
    expect(ships(SCORE_FOR_LIFE[0]! - 1)).toBe(3);
    expect(ships(SCORE_FOR_LIFE[0]!)).toBe(4);
    expect(ships(SCORE_FOR_LIFE[1]!)).toBe(5);
  });
});

describe('after a lost try', () => {
  const ships = (difficulty: DifficultyId, tries: number): number => makeRun({ difficulty, tries }).player.lives;

  it('there is one more ship, so that nobody is stuck forever', () => {
    for (const mode of ['easy', 'medium'] as const) {
      expect([0, 1, 2, 3].map((n) => ships(mode, n))).toEqual([3, 4, 5, 6]);
      expect(ships(mode, 40)).toBe(3 + DIFFICULTIES[mode].reserves);
    }
  });

  it('but not on Hard', () => {
    expect(ships('hard', 5)).toBe(3);
  });
});
