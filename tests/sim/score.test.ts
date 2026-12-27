import { describe, expect, it } from 'vitest';
import { CHAIN, SCORE_FOR_LIFE } from '@/sim/config';
import { damagePlayer } from '@/sim/player';
import type { World } from '@/sim/world';
import { emptyRun, steps } from '../helpers';

/** Something to shoot at, far away from the shots. */
const target = (w: World): void => {
  w.spawnEnemy('bulwark', 14, -24, { state: 99, hp: 5000, maxHp: 5000 });
  w.player.invuln = 999;
};

describe('kill chain', () => {
  it('raises the multiplier every few kills, up to the maximum', () => {
    const w = emptyRun();
    for (let i = 0; i < CHAIN.killsPerStep - 1; i++) w.score.kill(w, 10);
    expect(w.score.multiplier).toBe(1);
    w.score.kill(w, 10);
    expect(w.score.multiplier).toBe(2);
    for (let i = 0; i < 200; i++) w.score.kill(w, 10);
    expect(w.score.multiplier).toBe(CHAIN.maxMultiplier);
    expect(w.stats.bestMultiplier).toBe(CHAIN.maxMultiplier);
  });

  it('multiplies the points', () => {
    const w = emptyRun();
    expect(w.score.kill(w, 100)).toBe(100);
    w.score.chain = CHAIN.killsPerStep * 3 - 1;
    expect(w.score.kill(w, 100)).toBe(400);
  });

  it('holds for a moment, then falls step by step', () => {
    const w = emptyRun();
    target(w);
    for (let i = 0; i < CHAIN.killsPerStep * 3; i++) w.score.kill(w, 10);
    expect(w.score.multiplier).toBe(4);
    steps(w, CHAIN.holdTime - 0.1);
    expect(w.score.multiplier).toBe(4);
    steps(w, 0.2);
    expect(w.score.multiplier).toBe(3);
    steps(w, CHAIN.dropTime);
    expect(w.score.multiplier).toBe(2);
    steps(w, 10);
    expect(w.score.multiplier).toBe(1);
  });

  it('waits as long as there is nothing to shoot at', () => {
    const w = emptyRun();
    for (let i = 0; i < CHAIN.killsPerStep * 3; i++) w.score.kill(w, 10);
    steps(w, 20);
    expect(w.score.multiplier).toBe(4);
    target(w);
    steps(w, CHAIN.holdTime + 0.1);
    expect(w.score.multiplier).toBe(3);
  });

  it('one kill in time keeps it alive', () => {
    const w = emptyRun();
    target(w);
    for (let i = 0; i < CHAIN.killsPerStep; i++) w.score.kill(w, 10);
    for (let i = 0; i < 5; i++) {
      steps(w, CHAIN.holdTime - 0.3);
      w.score.kill(w, 10);
    }
    expect(w.score.multiplier).toBe(2);
  });

  it('does not run out while a boss flies in', () => {
    const w = emptyRun();
    for (let i = 0; i < CHAIN.killsPerStep; i++) w.score.kill(w, 10);
    w.phase = 'boss';
    w.phaseT = 0;
    steps(w, 4);
    expect(w.score.multiplier).toBe(2);
  });

  it('a hit on the hull halves it, a hit on the shield does not', () => {
    const w = emptyRun();
    for (let i = 0; i < CHAIN.killsPerStep * 6; i++) w.score.kill(w, 10);
    damagePlayer(w, 5, 0, 1);
    expect(w.score.multiplier).toBe(7);
    w.player.shield = 0;
    w.player.invuln = 0;
    damagePlayer(w, 5, 0, 1);
    expect(w.score.multiplier).toBe(4);
  });
});

describe('points', () => {
  it('higher difficulties pay more', () => {
    const points = (['cadet', 'pilot', 'ace', 'eclipse'] as const).map((difficulty) => {
      const w = emptyRun({ difficulty });
      return w.score.kill(w, 100);
    });
    expect(points).toEqual([...points].sort((a, b) => a - b));
  });

  it('give an extra ship at fixed scores, once each', () => {
    const w = emptyRun();
    const { lives } = w.player;
    w.score.add(w, SCORE_FOR_LIFE[0] - 1);
    expect(w.player.lives).toBe(lives);
    w.score.add(w, 1);
    expect(w.player.lives).toBe(lives + 1);
    w.score.add(w, 100);
    expect(w.player.lives).toBe(lives + 1);
    for (let i = 0; i < 100; i++) w.score.add(w, 50_000);
    expect(w.player.lives).toBe(lives + SCORE_FOR_LIFE.length);
    expect(w.drainEvents().filter((e) => e.t === 'extraLife')).toHaveLength(SCORE_FOR_LIFE.length);
  });
});
