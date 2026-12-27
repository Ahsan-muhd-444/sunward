/** Shared by the tools that take pictures: opens the game and lets the autopilot fly to an interesting place. */
import type { Browser, Page } from 'playwright';

export interface GameWindow {
  width: number;
  height: number;
  /** Real pixels per pixel of the page. */
  scale?: number;
  /** Saved data, as the game keeps it in the browser. */
  store?: Record<string, unknown>;
}

/** Opens the game on the development server in a window of its own, with its own saves, and waits until it is loaded. */
export const openGame = async (
  browser: Browser,
  { width, height, scale = 1, store = {} }: GameWindow,
): Promise<Page> => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.addInitScript((data) => {
    for (const [key, value] of Object.entries(data)) localStorage.setItem(`sunward:${key}`, JSON.stringify(value));
  }, store);
  await page.goto(process.env.URL ?? 'http://localhost:5173/');
  await page.waitForFunction('window.sunward?.state.get().ready', null, { timeout: 60_000 });
  await page.evaluate('window.sunward.enter()');
  return page;
};

export interface Goal {
  sector: string;
  /** Number of the wave, or the entrance of the boss. */
  wave: number | 'boss';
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
    const there = () => (${JSON.stringify(wave)} === 'boss' ? world.phase === 'boss' : world.waveIndex >= ${JSON.stringify(wave)});
    for (let i = 0; i < 120 * 500 && !there(); i++) {
      world.step(ahead.think(world));
      if (i % 32 === 0) world.drainEvents();
    }
    world.player.lives = 3;
    window.arrived = world.time;
  })()`);
};

/** Waits until the flight has gone on for some seconds of game time. */
export const flyOn = (page: Page, seconds: number): Promise<unknown> =>
  page.waitForFunction(`window.sunward.session.world.time >= window.arrived + ${seconds}`, null, {
    polling: 'raf',
    timeout: 60_000,
  });
