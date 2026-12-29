import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { BRIEFINGS, CHOICES, ENDING, LAMP_ENDING, LETTERS, RADIO, SECOND_ENDING, SPEAKERS } from '@/content/story';

const all = Object.entries(RADIO);
const said = (who: string): string[] => all.filter(([, r]) => r.who === who).map(([id]) => id);

describe('the story', () => {
  it('has a letter, a find and an open question behind every boss', () => {
    for (const id of SECTOR_ORDER) {
      const l = LETTERS[id];
      expect(l.found.name.length, id).toBeGreaterThan(3);
      for (const text of [l.found.text, l.noor, l.hook]) {
        expect(text, text).toMatch(/^[A-Z]/);
        expect(text, text).toMatch(/[.?!]$/);
        expect(text, text).not.toMatch(/ {2}|\u2014/);
      }
      // Two or three lines, not a novel.
      expect(l.noor.length, id).toBeLessThan(190);
      expect(l.hook.length, id).toBeLessThan(150);
    }
    expect(new Set(SECTOR_ORDER.map((id) => LETTERS[id].found.name)).size).toBe(SECTOR_ORDER.length);
    // A question makes somebody want to know the answer. The last letter needs none.
    const asking = SECTOR_ORDER.filter((id) => LETTERS[id].hook.includes('?'));
    expect(asking.length).toBeGreaterThanOrEqual(6);
  });

  it('counts how much light is left at home', () => {
    const light = SECTOR_ORDER.map((id) => BRIEFINGS[id].light);
    expect(light.slice(0, 5)).toEqual([91, 84, 76, 67, 58]);
    // The shell is broken, everything is well for one day, and then it falls again.
    expect(light.slice(5)).toEqual([97, 92, 86, 79, 71]);
  });

  it('has somebody new to listen to in every part of the way', () => {
    for (const id of SECTOR_ORDER) {
      const here = all.filter(([key]) => key.startsWith(`${id}.`)).map(([, r]) => r.who);
      expect(new Set(here).size, id).toBeGreaterThanOrEqual(2);
    }
    for (const who of Object.keys(SPEAKERS)) expect(said(who).length, who).toBeGreaterThan(0);
  });

  it('leaves Wren behind before the last level', () => {
    expect(said('wren').some((id) => id.startsWith('glass.'))).toBe(true);
    expect(said('wren').filter((id) => id.startsWith('horizon.'))).toEqual([]);
    // Down there time is slow. Noor is older in every message.
    expect(said('noor').filter((id) => id.startsWith('horizon.')).length).toBeGreaterThanOrEqual(3);
  });

  it('asks three things that nobody else can answer', () => {
    expect(Object.keys(CHOICES)).toEqual(['twins', 'nest', 'lamp']);
    expect(SECTOR_ORDER.filter((id) => LETTERS[id].choice)).toEqual(['cinder', 'nest', 'horizon']);
    for (const c of Object.values(CHOICES)) {
      expect(c.question).toMatch(/\?$/);
      expect(c.options).toHaveLength(2);
      for (const o of c.options) expect(o.text.length).toBeGreaterThan(20);
    }
  });

  it('ends in two ways, with the same pictures and other words', () => {
    expect(LAMP_ENDING.map((e) => e.id)).toEqual(SECOND_ENDING.map((e) => e.id));
    expect(LAMP_ENDING.filter((e, i) => e.text === SECOND_ENDING[i]!.text).length).toBeLessThan(3);
    for (const e of [...ENDING, ...SECOND_ENDING, ...LAMP_ENDING]) expect(e.text).toMatch(/^[A-Z"].*[."]$/);
  });

  it('is short enough to be read while something shoots', () => {
    const calm = /\.(start|voice|echo|silence|noor\d|friends|truce)$|^again\./;
    for (const [id, r] of all) expect(r.text.length, r.text).toBeLessThanOrEqual(calm.test(id) ? 100 : 72);
    // The first line of a level tells the story, so it belongs to a person at home.
    for (const id of SECTOR_ORDER) expect(['halden', 'noor']).toContain(RADIO[`${id}.start`]!.who);
    expect(SECTORS.rime.stages).toHaveLength(4);
  });
});
