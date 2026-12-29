/** Shared by the tools that take pictures: opens the game and lets the autopilot fly to an interesting place. */
import type { Browser, Page } from 'playwright';
import { LESSON_ORDER } from '../src/content/lessons.ts';
import { THREAT_ORDER } from '../src/content/threats.ts';

export interface GameWindow {
  width: number;
  height: number;
  /** Real pixels per pixel of the page. */
  scale?: number;
  /** A phone or a tablet. The game notices it with the first touch in flight. */
  touch?: boolean;
  /** Saved data, as the game keeps it in the browser. */
  store?: Record<string, unknown>;
}

const cleared = (rank: string, score: number, time: number) => ({
  cleared: true,
  rank,
  score,
  time,
  difficulty: 'medium',
});
/** Nobody has to be introduced any more, and nothing is taught. For pictures and measurements. */
export const seasoned = { learned: LESSON_ORDER, met: THREAT_ORDER };

/** The save of somebody who has won seven sectors and bought a few things. The plane has the powers of these sectors. */
export const veteran = {
  ...seasoned,
  totals: { runs: 9 },
  salvage: 1240,
  owned: ['kestrel', 'mistral', 'bastion'],
  upgrades: { hull: 2, shield: 3, damage: 3, missiles: 1, thrusters: 2 },
  finished: true,
  sectors: {
    rime: cleared('S', 150_000, 251),
    tempest: cleared('A', 171_000, 274),
    foundry: cleared('B', 192_000, 291),
    cinder: cleared('A', 214_000, 288),
    corona: cleared('B', 236_000, 312),
    wake: cleared('B', 251_000, 306),
    beacon: cleared('C', 268_000, 331),
  },
};

/** Opens the game on the development server in a window of its own, with its own saves, and waits until it is loaded. */
export const openGame = async (
  browser: Browser,
  { width, height, scale = 1, touch = false, store = {} }: GameWindow,
): Promise<Page> => {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: touch,
    isMobile: touch,
  });
  await page.addInitScript((data) => {
    for (const [key, value] of Object.entries(data))
      localStorage.setItem(`sunward:${key === 'profile' ? 'profile-3' : key}`, JSON.stringify(value));
  }, store);
  await page.goto(process.env.URL ?? 'http://localhost:5173/');
  await page.waitForFunction('window.sunward?.state.get().ready', null, { timeout: 60_000 });
  await page.evaluate('window.sunward.enter()');
  return page;
};

/** Takes the card of every new award away at once. Otherwise it lies over half of the pictures. */
export const noAwards = (page: Page): Promise<unknown> =>
  page.evaluate(`{
    const { state } = window.sunward;
    state.subscribe(() => {
      if (state.get().awards.length > 0) state.set({ awards: [] });
    });
  }`);

/** All sectors in the order of the campaign, asked from the game itself. */
export const allSectors = (page: Page): Promise<string[]> =>
  page.evaluate("import('/src/content/sectors/index.ts').then((m) => [...m.SECTOR_ORDER])");

export interface Goal {
  sector: string;
  /** Number of the wave, the first three gates, or the entrance of the boss. */
  wave: number | 'gates' | 'boss';
  seed?: number;
}

/** Starts a flight, skips ahead to the goal without drawing, and leaves the controls to the autopilot. */
export const flyTo = async (page: Page, { sector, wave, seed = 7 }: Goal): Promise<void> => {
  await page.evaluate(`(async () => {
    const { Bot } = await import('/src/sim/bot.ts');
    const app = window.sunward;
    const pilot = new Bot(1);
    app.engine.input.poll = () => pilot.think(app.session.world);
    app.launch({ mode: 'sector', sector: '${sector}', seed: ${seed} });
    await new Promise((done) => setTimeout(done, 1600));
    // The game would pause as soon as somebody works in another window.
    document.hasFocus = () => true;
    const world = app.session.world;
    world.player.stats.lives = world.player.lives = 99;
    const ahead = new Bot(1);
    const wave = ${JSON.stringify(wave)};
    const there = () =>
      wave === 'boss' ? world.phase === 'boss' : wave === 'gates' ? world.offer !== null : world.waveIndex >= wave;
    for (let i = 0; i < 120 * 500 && !there(); i++) {
      world.step(ahead.think(world));
      if (i % 32 === 0) world.drainEvents();
    }
    world.player.lives = 3;
    window.arrived = world.time;
    // The clock stands still until the name of the level is gone from the display.
    world.step = () => {};
    await new Promise((done) => setTimeout(done, 4500));
    delete world.step;
  })()`);
};

/** Nobody steers any more. Gates stop in front of the ship then and wait. */
export const letGo = (page: Page): Promise<unknown> =>
  page.evaluate(`{
    const still = {
      moveX: 0, moveZ: 0, target: null, fire: false, dash: false, nova: false, overdrive: false, pick: 0,
    };
    window.sunward.engine.input.poll = () => still;
  }`);

/** Waits until the flight has gone on for some seconds of game time. */
export const flyOn = (page: Page, seconds: number): Promise<unknown> =>
  page.waitForFunction(`window.sunward.session.world.time >= window.arrived + ${seconds}`, null, {
    polling: 'raf',
    timeout: 60_000,
  });
