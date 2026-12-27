import { describe, expect, it } from 'vitest';
import { ACTIONS, bindKey, DEFAULT_KEYS, DEFAULT_SETTINGS, readSettings } from '@/game/settings';
import { Store } from '@/game/store';
import { clock, duration, thousands } from '@/ui/common/format';
import { keyName } from '@/ui/common/keys';

describe('settings', () => {
  it('come back the way they were saved', () => {
    const s = {
      ...DEFAULT_SETTINGS,
      quality: 'ultra' as const,
      camera: 'chase' as const,
      shake: 0.3,
      music: 0,
      hudScale: 1.2,
      mouse: false,
    };
    expect(readSettings(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it.each<[string, unknown]>([
    ['nothing', null],
    [
      'nonsense',
      { quality: 'extreme', camera: 4, shake: 'much', keys: { up: 'KeyW', down: [1, 2] }, master: Number.NaN },
    ],
  ])('fall back to the defaults from %s', (_name, raw) => {
    expect(readSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('stay in their range', () => {
    expect(readSettings({ master: 40, sfx: -1, shake: 9, hudScale: 100 })).toMatchObject({
      master: 1,
      sfx: 0,
      shake: 1,
      hudScale: 1.3,
    });
  });

  it('never share the default keys, so changing them cannot break a reset', () => {
    readSettings(null).keys.up = ['KeyX', ''];
    readSettings({}).keys.up = ['KeyX', ''];
    expect(DEFAULT_KEYS.up).toEqual(['KeyW', 'ArrowUp']);
  });
});

describe('keys', () => {
  it('no key does two things at the start', () => {
    const all = ACTIONS.flatMap(({ id }) => DEFAULT_KEYS[id]).filter(Boolean);
    expect(new Set(all).size).toBe(all.length);
  });

  it('a new key replaces the old one', () => {
    const next = bindKey(DEFAULT_KEYS, { action: 'dash', index: 0 }, 'KeyF');
    expect(next.dash).toEqual(['KeyF', 'KeyK']);
    expect(DEFAULT_KEYS.dash).toEqual(['ShiftLeft', 'KeyK']);
  });

  it('a key that is taken changes places, so nothing is left without a key', () => {
    const next = bindKey(DEFAULT_KEYS, { action: 'dash', index: 0 }, 'KeyW');
    expect(next.dash[0]).toBe('KeyW');
    expect(next.up[0]).toBe('ShiftLeft');
    const all = ACTIONS.flatMap(({ id }) => next[id]).filter(Boolean);
    expect(new Set(all).size).toBe(all.length);
  });

  it('choosing the same key again changes nothing', () => {
    expect(bindKey(DEFAULT_KEYS, { action: 'up', index: 0 }, 'KeyW')).toEqual(DEFAULT_KEYS);
  });

  it('are shown the way they are printed on the keyboard', () => {
    expect(['KeyW', 'Digit4', 'Space', 'ShiftLeft', 'ArrowUp', 'Numpad7', 'F5', ''].map(keyName)).toEqual([
      'W',
      '4',
      'Space',
      'Shift',
      '\u2191',
      'Num 7',
      'F5',
      'None',
    ]);
  });
});

describe('Store', () => {
  it('tells its listeners only about real changes', () => {
    const s = new Store({ a: 1, b: 'x' });
    let calls = 0;
    const off = s.subscribe(() => calls++);
    s.set({ a: 1 });
    expect(calls).toBe(0);
    s.set({ a: 2 });
    s.set({ a: 2, b: 'y' });
    expect(calls).toBe(2);
    expect(s.get()).toEqual({ a: 2, b: 'y' });
    off();
    s.set({ a: 3 });
    expect(calls).toBe(2);
  });

  it('gives React a new object after a change and the same one otherwise', () => {
    const s = new Store({ a: 1 });
    const before = s.get();
    s.set({ a: 1 });
    expect(s.get()).toBe(before);
    s.set({ a: 2 });
    expect(s.get()).not.toBe(before);
  });
});

describe('numbers on screen', () => {
  it('large ones are split into groups', () => {
    expect([0, 999, 1000, 128_400, 1_234_567].map(thousands)).toEqual([
      '0',
      '999',
      '1\u2009000',
      '128\u2009400',
      '1\u2009234\u2009567',
    ]);
  });

  it('times are easy to read', () => {
    expect([0, 9, 59.4, 59.6, 60, 134.2, 3600].map(clock)).toEqual([
      '0:00',
      '0:09',
      '0:59',
      '1:00',
      '1:00',
      '2:14',
      '60:00',
    ]);
    expect([0, 90, 3600, 5400].map(duration)).toEqual(['0 min', '2 min', '1 h 0 min', '1 h 30 min']);
  });
});
