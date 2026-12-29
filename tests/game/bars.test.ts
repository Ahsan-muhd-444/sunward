import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)';

/** An iPhone on its side, 852 by 393. The bars of the browser take 100 of the 393. */
const phone = async ({ agent = IPHONE, bars = 100, installed = false, framed = false } = {}) => {
  vi.resetModules();
  const classes = new Set<string>();
  const heard: Record<string, (() => void)[]> = {};
  const page = {
    innerWidth: 852,
    innerHeight: 393 - bars,
    scrollY: 0,
    say: (event: string) => (heard[event] ?? []).forEach((f) => f()),
  };
  vi.stubGlobal('document', {
    fullscreenEnabled: false,
    fullscreenElement: null,
    documentElement: {
      classList: {
        add: (c: string) => classes.add(c),
        toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)),
      },
    },
    addEventListener: () => undefined,
  });
  vi.stubGlobal('screen', { width: 393, height: 852 });
  vi.stubGlobal('navigator', { userAgent: agent });
  vi.stubGlobal('matchMedia', () => ({ matches: installed }));
  for (const key of ['innerWidth', 'innerHeight', 'scrollY'] as const) {
    vi.stubGlobal(key, undefined);
    Object.defineProperty(globalThis, key, { configurable: true, get: () => page[key] });
  }
  const self = {};
  vi.stubGlobal('self', self);
  vi.stubGlobal('top', framed ? {} : self);
  vi.stubGlobal('scrollTo', (_: number, y: number) => (page.scrollY = y));
  vi.stubGlobal('addEventListener', (event: string, f: () => void) => (heard[event] ??= []).push(f));
  const game = await import('@/game/bars');
  game.watchBars();
  const swipe = (to = 180): void => {
    page.scrollY = to;
    page.say('scroll');
    vi.advanceTimersByTime(1000);
  };
  const resize = (barsNow: number): void => {
    page.innerHeight = 393 - barsNow;
    page.say('resize');
  };
  return { ...game, page, classes, swipe, resize, ask: () => game.bars.get().ask };
};

describe('the bars of Safari on an iPhone', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));

  it('asks for a swipe, and the page can be scrolled for it', async () => {
    const p = await phone();
    expect(p.ask()).toBe('swipe');
    expect(p.classes).toContain('tall');
  });

  it('is quiet on every other phone, from the home screen, inside another page, and without a bar', async () => {
    const others = [{ agent: 'Mozilla/5.0 (Linux; Android 16)' }, { installed: true }, { framed: true }, { bars: 0 }];
    for (const other of others) {
      const p = await phone(other);
      expect([p.ask(), p.classes.size]).toEqual([null, 0]);
    }
  });

  it('is done when the bars are gone, and the page stays where it is, or they would come back', async () => {
    const p = await phone();
    p.resize(0);
    p.swipe();
    expect([p.ask(), p.page.scrollY]).toEqual([null, 180]);
    expect(p.classes).toContain('tall');
  });

  it('asks again when a tap on the upper edge or a turn of the phone has brought them back', async () => {
    const p = await phone();
    p.resize(0);
    p.swipe();
    p.resize(100);
    // From the start of the page, so that there is always room for the next swipe.
    expect([p.ask(), p.page.scrollY]).toEqual(['swipe', 0]);
  });

  it('explains the home screen when the swipe has changed nothing', async () => {
    const p = await phone();
    p.swipe();
    expect(p.ask()).toBe('home');
  });

  it('a phone that is held upright gets the note about turning it, and not this one', async () => {
    const p = await phone({ bars: 0 });
    [p.page.innerWidth, p.page.innerHeight] = [393, 660];
    p.page.say('resize');
    expect(p.ask()).toBe(null);
  });

  it('never asks again after somebody has said no', async () => {
    const p = await phone();
    p.keepBars();
    expect(p.ask()).toBe(null);
    p.resize(0);
    p.resize(100);
    expect(p.ask()).toBe(null);
  });
});
