import { describe, expect, it } from 'vitest';
import { Clock } from '@/game/clock';
import type { SimEvent } from '@/sim/events';

const slowest = (e: Partial<SimEvent>): number => {
  const clock = new Clock();
  clock.handle([e as SimEvent]);
  let least = 1;
  for (let i = 0; i < 30; i++) {
    clock.advance(1 / 60, () => {});
    least = Math.min(least, clock.scale);
  }
  expect(clock.scale).toBe(1);
  return least;
};

describe('the weight of a kill', () => {
  it('is felt with big and burning enemies, and small ones never stop the fight', () => {
    expect(slowest({ t: 'kill', enemy: 'mite', elite: false })).toBe(1);
    expect(slowest({ t: 'kill', enemy: 'dart', elite: false })).toBe(1);
    expect(slowest({ t: 'kill', enemy: 'dart', elite: true })).toBeLessThan(0.4);
    expect(slowest({ t: 'kill', enemy: 'brood', elite: false })).toBeLessThan(0.4);
  });
});
