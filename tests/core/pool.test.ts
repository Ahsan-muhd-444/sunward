import { describe, expect, it } from 'vitest';
import { Pool } from '@/core/pool';

const create = (): Pool<{ n: number }> => new Pool(4, () => ({ n: 0 }));

describe('Pool', () => {
  it('hands out items until it is full', () => {
    const p = create();
    for (let i = 0; i < 4; i++) expect(p.spawn()).not.toBeNull();
    expect(p.spawn()).toBeNull();
    expect(p.count).toBe(4);
  });

  it('keeps live items together when one in the middle is freed', () => {
    const p = create();
    for (let i = 0; i < 4; i++) p.spawn()!.n = i;
    p.free(1);
    expect(
      p.items
        .slice(0, p.count)
        .map((x) => x.n)
        .sort(),
    ).toEqual([0, 2, 3]);
  });

  it('never creates objects after the start', () => {
    let made = 0;
    const p = new Pool(3, () => ({ id: made++ }));
    for (let round = 0; round < 50; round++) {
      while (p.spawn());
      p.free(0);
      p.free(p.count - 1);
      p.clear();
    }
    expect(made).toBe(3);
    // Swapping must never lose or double an item.
    expect(new Set(p.items.map((x) => x.id)).size).toBe(3);
  });

  it('visits every item exactly once while items are being freed', () => {
    const p = create();
    for (let i = 0; i < 4; i++) p.spawn()!.n = i;
    const seen: number[] = [];
    p.forEach((x, i) => {
      seen.push(x.n);
      if (x.n % 2 === 0) p.free(i);
    });
    expect(seen.sort()).toEqual([0, 1, 2, 3]);
    expect(p.count).toBe(2);
  });

  it('find only looks at live items', () => {
    const p = create();
    p.spawn()!.n = 7;
    expect(p.find((x) => x.n === 7)?.n).toBe(7);
    p.clear();
    expect(p.find((x) => x.n === 7)).toBeNull();
  });
});
