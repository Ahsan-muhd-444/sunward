import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Setup {
  /** A finger is the main way to use it. */
  touch?: boolean;
  /** The shorter side of the screen. */
  short?: number;
  allowed?: boolean;
  tapped?: boolean;
  agent?: string;
  installed?: boolean;
}

/** A browser that writes down what the page asks for. */
const browser = async ({ touch = true, short = 390, allowed = true, tapped = true, agent = '', installed }: Setup) => {
  vi.resetModules();
  const asked: string[] = [];
  const listeners: (() => void)[] = [];
  const doc = {
    fullscreenEnabled: allowed,
    fullscreenElement: null as object | null,
    documentElement: {
      requestFullscreen: () => {
        asked.push('full');
        doc.fullscreenElement = {};
        listeners.forEach((f) => f());
        return Promise.resolve();
      },
    },
    exitFullscreen: () => {
      asked.push('leave');
      doc.fullscreenElement = null;
      listeners.forEach((f) => f());
      return Promise.resolve();
    },
    addEventListener: (_: string, f: () => void) => void listeners.push(f),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('screen', {
    width: short,
    height: short * 2,
    orientation: { lock: (to: string) => (asked.push(to), Promise.reject(new Error('not on this device'))) },
  });
  vi.stubGlobal('navigator', { userAgent: agent, userActivation: { isActive: tapped } });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('display-mode') ? installed === true : touch,
  }));
  /** The browser or a gesture of the phone ends it, and not our own button. */
  const thrownOut = (): void => {
    doc.fullscreenElement = null;
    listeners.forEach((f) => f());
  };
  return { ...(await import('@/game/fullScreen')), asked, thrownOut };
};

const settled = (): Promise<void> => new Promise((done) => setTimeout(done));

describe('full screen', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('on a phone the first tap hides the bar of the browser and turns the picture sideways', async () => {
    const b = await browser({});
    b.fillScreen();
    await settled();
    expect(b.asked).toEqual(['full', 'landscape']);
    expect(b.fullScreen.get().on).toBe(true);
  });

  it('a tablet keeps the way it is held', async () => {
    const b = await browser({ short: 820 });
    b.fillScreen();
    await settled();
    expect(b.asked).toEqual(['full']);
  });

  it('a computer is never asked, and neither is a browser that forbids it or that nobody has tapped', async () => {
    for (const setup of [{ touch: false }, { allowed: false }, { tapped: false }]) {
      const b = await browser(setup);
      b.fillScreen();
      await settled();
      expect(b.asked).toEqual([]);
    }
  });

  it('comes back with the next flight when a gesture of the phone has ended it', async () => {
    const b = await browser({});
    b.fillScreen();
    b.thrownOut();
    expect(b.fullScreen.get().on).toBe(false);
    b.fillScreen();
    expect(b.asked.filter((x) => x === 'full')).toHaveLength(2);
  });

  it('stays away when somebody has left it with the button, until they press it again', async () => {
    const b = await browser({});
    b.fillScreen();
    await settled();
    b.toggleFullScreen();
    b.fillScreen();
    await settled();
    expect(b.asked).toEqual(['full', 'landscape', 'leave']);
    b.toggleFullScreen();
    expect(b.fullScreen.get().on).toBe(true);
  });

  it('only an iPhone in the browser needs the home screen', async () => {
    const agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)';
    expect((await browser({ agent, allowed: false })).needsHomeScreen()).toBe(true);
    // It was started from the home screen, so there is no bar.
    expect((await browser({ agent, allowed: false, installed: true })).needsHomeScreen()).toBe(false);
    // Should Apple allow it one day, the tap is enough.
    expect((await browser({ agent, allowed: true })).needsHomeScreen()).toBe(false);
    expect((await browser({ agent: 'Mozilla/5.0 (Linux; Android 16)' })).needsHomeScreen()).toBe(false);
  });
});
