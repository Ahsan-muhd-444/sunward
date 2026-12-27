import { describe, expect, it } from 'vitest';
import { hashSeed, Rng } from '@/core/rng';

const many = (n: number, f: () => number): number[] => Array.from({ length: n }, f);

describe('Rng', () => {
  it('repeats itself for the same seed and differs for another one', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const c = new Rng(43);
    const list = many(50, () => a.next());
    expect(many(50, () => b.next())).toEqual(list);
    expect(many(50, () => c.next())).not.toEqual(list);
    expect(a.seedState).toBe(b.seedState);
  });

  it('is spread evenly between 0 and 1', () => {
    const rng = new Rng(7);
    const buckets = Array.from({ length: 10 }, () => 0);
    for (let i = 0; i < 20_000; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      buckets[Math.floor(v * 10)]!++;
    }
    for (const n of buckets) expect(Math.abs(n - 2000)).toBeLessThan(250);
  });

  it('int includes both ends and nothing else', () => {
    const rng = new Rng(3);
    const seen = new Set(many(500, () => rng.int(2, 5)));
    expect([...seen].sort()).toEqual([2, 3, 4, 5]);
  });

  it('weighted follows the weights and never picks a weight of zero', () => {
    const rng = new Rng(11);
    const items = [
      { item: 'often', weight: 9 },
      { item: 'rarely', weight: 1 },
      { item: 'never', weight: 0 },
    ];
    const count: Record<string, number> = { often: 0, rarely: 0, never: 0 };
    for (let i = 0; i < 10_000; i++) count[rng.weighted(items)]!++;
    expect(count.never).toBe(0);
    expect(count.often! / count.rarely!).toBeGreaterThan(7);
    expect(count.often! / count.rarely!).toBeLessThan(12);
  });

  it('pick, sign and chance use the whole range', () => {
    const rng = new Rng(5);
    expect(new Set(Array.from({ length: 200 }, () => rng.pick(['a', 'b', 'c']))).size).toBe(3);
    expect(new Set(many(100, () => rng.sign()))).toEqual(new Set([1, -1]));
    expect(many(200, () => Number(rng.chance(0))).every((v) => v === 0)).toBe(true);
    expect(many(200, () => Number(rng.chance(1))).every((v) => v === 1)).toBe(true);
  });
});

describe('hashSeed', () => {
  it('gives different texts different numbers', () => {
    const seeds = ['rime', 'tempest', 'foundry', 'cinder', 'corona', '', 'emir'].map(hashSeed);
    expect(new Set(seeds).size).toBe(seeds.length);
    for (const s of seeds) expect(Number.isInteger(s) && s >= 0).toBe(true);
  });
});
