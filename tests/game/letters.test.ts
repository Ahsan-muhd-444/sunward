import { describe, expect, it } from 'vitest';
import { letterAfter, letterToRead } from '@/game/letters';
import { choose, newProfile, readProfile, type Profile } from '@/game/profile';
import { filmAfter, filmToWatch } from '@/game/ending';
import { configFor, type RunSetup } from '@/game/runSetup';
import { makeRun, steps } from '../helpers';
import { idleInput } from '@/sim/bot';

const setup = (s: Partial<RunSetup>): RunSetup => ({
  mode: 'sector',
  sector: 'horizon',
  difficulty: 'medium',
  seed: 1,
  ...s,
});
const cleared = (...ids: ('rime' | 'cinder')[]): Profile => {
  const p = newProfile();
  for (const id of ids) p.sectors[id] = { cleared: true, rank: 'A', score: 1, time: 1, difficulty: 'easy' };
  return p;
};

describe('letters from home', () => {
  it('come once, after the first win', () => {
    expect(letterAfter({ sector: 'rime', first: 500 })).toBe('rime');
    expect(letterAfter({ sector: 'rime', first: 0 })).toBeNull();
  });

  it('can be read again on the star chart', () => {
    expect(letterToRead(newProfile(), 'rime')).toBe(false);
    expect(letterToRead(cleared('rime'), 'rime')).toBe(true);
    expect(letterToRead(cleared('rime'), 'cinder')).toBe(false);
  });
});

describe('what was chosen', () => {
  it('is kept, read back, and never damaged by a broken save', () => {
    const p = { ...newProfile(), ...choose(newProfile(), 'twins', 'home') };
    expect(p.choices).toEqual({ twins: 'home' });
    expect(readProfile(JSON.parse(JSON.stringify(p))).choices).toEqual({ twins: 'home' });
    expect(readProfile({ choices: { twins: 'x', nest: 'spare', other: 1 } }).choices).toEqual({ nest: 'spare' });
    expect(readProfile({ choices: 7 }).choices).toEqual({});
  });

  it('changes the flights that come later', () => {
    const p = { ...newProfile(), choices: { twins: 'home', nest: 'spare' } as const };
    expect(configFor(setup({ sector: 'corona' }), p)).toMatchObject({ lent: true });
    expect(configFor(setup({ sector: 'corona' }), newProfile()).lent).toBeUndefined();
    expect(configFor(setup({}), p)).toMatchObject({ friends: true, truce: true });
    expect(configFor(setup({}), newProfile()).friends).toBeUndefined();
    expect(configFor(setup({ sector: 'glass' }), p).friends).toBeUndefined();
    expect(configFor(setup({ mode: 'endless' }), p).friends).toBeUndefined();
  });

  it('a lent ship is missing, but never the last one', () => {
    expect(makeRun({ sector: 'corona', lent: true }).player.lives).toBe(makeRun({ sector: 'corona' }).player.lives - 1);
  });

  it('friends fly beside the ship, and come back after a gate', () => {
    const w = makeRun({ sector: 'horizon', friends: true });
    expect(w.player.drones).toBe(2);
    expect(makeRun({ sector: 'horizon' }).player.drones).toBe(0);
    w.player.drones = 0;
    w.save(1);
    expect(w.player.drones).toBe(2);
  });

  it('Mites remember who left their nest alone', () => {
    const shots = (truce: boolean): number => {
      const w = makeRun({ sector: 'horizon', difficulty: 'hard', truce });
      let sum = 0;
      for (let i = 0; i < 120; i++) {
        steps(w, 0.1, (x) => {
          x.player.invuln = 1;
          return idleInput();
        });
        sum += [...Array(w.enemies.count).keys()].filter((k) => {
          const e = w.enemies.items[k]!;
          return e.kind === 'mite' && e.a === 1;
        }).length;
      }
      return sum;
    };
    expect(shots(false)).toBeGreaterThan(0);
    expect(shots(true)).toBe(0);
  });

  it('decides how it ends', () => {
    expect(filmAfter('horizon', {})).toBe('stars');
    expect(filmAfter('horizon', { lamp: 'stars' })).toBe('stars');
    expect(filmAfter('horizon', { lamp: 'carry' })).toBe('lamp');
    expect(filmAfter('corona', { lamp: 'carry' })).toBe('sun');
    expect(filmToWatch({ finished: true, starsBack: true, choices: { lamp: 'carry' } }, 'horizon')).toBe('lamp');
  });
});

describe('a new try', () => {
  const lines = (tries: number, sector: 'rime' | 'horizon' = 'rime'): string[] => {
    const w = makeRun({ sector, tries });
    const events = steps(w, 6, (x) => {
      x.player.invuln = 1;
      return idleInput();
    });
    return events.flatMap((e) => (e.t === 'radio' ? [e.line] : []));
  };

  it('starts with something new from Wren instead of the same sentence', () => {
    expect(lines(0)).toContain('rime.start');
    const said = [1, 2, 3, 4].map((n) => lines(n)[0]);
    expect(new Set(said).size).toBe(4);
    for (const line of said) expect(line).toMatch(/^again\./);
  });

  it('is quiet where Wren is not on board any more', () => {
    expect(lines(2, 'horizon')).toEqual(['horizon.start']);
  });
});
