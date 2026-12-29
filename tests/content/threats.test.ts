import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { SIGNS } from '@/content/signs';
import { THREAT_ORDER, THREATS } from '@/content/threats';

const words = (text: string): number => text.split(/\s+/).length;

describe('everything that can hit the ship', () => {
  it('has a name of its own and an answer that can be read in flight', () => {
    expect(new Set(THREAT_ORDER.map((id) => THREATS[id].name)).size).toBe(THREAT_ORDER.length);
    for (const id of THREAT_ORDER) {
      expect(words(THREATS[id].answer), id).toBeLessThanOrEqual(8);
      expect(THREATS[id].answer, id).toMatch(/\.$/);
    }
  });

  it('has either a picture or a sign, and never both', () => {
    for (const id of THREAT_ORDER) {
      const drawn = ['enemies', 'bosses'].some((dir) => existsSync(`src/assets/${dir}/${id}.webp`));
      expect(id in SIGNS, id).toBe(!drawn);
    }
  });

  it('comes for the first time in exactly one level', () => {
    const fresh = SECTOR_ORDER.flatMap((id) => SECTORS[id].fresh);
    expect(new Set(fresh).size).toBe(fresh.length);
    expect(new Set(fresh)).toEqual(new Set(THREAT_ORDER));
  });

  it('every sign has a drawing of its own', () => {
    expect(new Set(Object.values(SIGNS)).size).toBe(Object.keys(SIGNS).length);
  });
});
