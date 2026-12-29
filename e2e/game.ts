import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type Page } from '@playwright/test';
import { rolldown } from 'rolldown';
import type { App } from '../src/game/app';
import type { Profile } from '../src/game/profile';
import type { Settings } from '../src/game/settings';
import type { Card, PlayerInput } from '../src/sim/types';
import type { World } from '../src/sim/world';

const root = fileURLToPath(new URL('..', import.meta.url));

/** What the tests may use inside the page. */
declare global {
  interface Window {
    sunward: App;
    /** Shaders that were built since the last look. */
    shaders: string[];
    pilot: { Bot: new (skill?: number) => { think(w: World): PlayerInput } };
  }
}

export type Saved = Partial<Record<'profile', Partial<Profile>> & Record<'settings', Partial<Settings>>>;

/** Messages of the graphics driver that say nothing about the game. */
const HARMLESS = /GPU stall due to ReadPixels|GroupMarkerNotSet/;

let pilotCode: Promise<string> | null = null;

/** The autopilot of the simulation as one script, so that it can also fly inside the page. */
const buildPilot = async (): Promise<string> => {
  const bundle = await rolldown({
    input: resolve(root, 'src/sim/bot.ts'),
    resolve: { alias: { '@': resolve(root, 'src') } },
  });
  const { output } = await bundle.generate({ format: 'iife', name: 'pilot' });
  await bundle.close();
  return output[0].code.replace(/^var pilot/, 'window.pilot');
};

export class Game {
  /** Errors and warnings in the console. There must be none. */
  readonly problems: string[] = [];
  /**
   * On a phone the first tap fills the whole screen, and Playwright cannot change the size of such a window. So the game
   * is refused here, like in a browser that does not allow it. The tests about full screen switch this off.
   */
  inWindow = true;

  constructor(
    readonly page: Page,
    private readonly touch = false,
  ) {
    page.on('pageerror', (e) => this.problems.push(`crash: ${e.message}`));
    page.on('console', (m) => {
      if ((m.type() === 'error' || m.type() === 'warning') && !HARMLESS.test(m.text()))
        this.problems.push(`${m.type()}: ${m.text()}`);
    });
  }

  /** Opens the game and waits until everything is loaded. `saved` is put into the browser before the first start. */
  async open(saved: Saved | string = {}, url = '/'): Promise<void> {
    await this.page.addInitScript((data) => {
      const P = WebGL2RenderingContext.prototype;
      const link = P.linkProgram;
      window.shaders = [];
      P.linkProgram = function (program) {
        window.shaders.push(
          /SHADER_NAME (\S+)/.exec(this.getShaderSource(this.getAttachedShaders(program)!.at(-1)!) ?? '')?.[1] ??
            'without a name',
        );
        link.call(this, program);
      };
      if (localStorage.length > 0) return;
      if (typeof data === 'string') localStorage.setItem('sunward:profile-3', data);
      else
        for (const [key, value] of Object.entries(data))
          localStorage.setItem(`sunward:${key === 'profile' ? 'profile-3' : key}`, JSON.stringify(value));
    }, saved);
    if (this.inWindow)
      await this.page.addInitScript(() => {
        Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('not in this test'));
      });
    await this.page.goto(url);
    await this.loaded();
  }

  async loaded(): Promise<void> {
    await expect(this.page.getByText(/Press any key|Tap to start/)).toBeVisible({ timeout: 400_000 });
  }

  /** Opens the game and goes on to the title. */
  async start(saved: Saved | string = {}, url = '/'): Promise<void> {
    await this.open(saved, url);
    const first = this.button(/^(Start|Continue)/);
    if (this.touch) {
      await this.page.touchscreen.tap(420, 200);
      await expect(first).toBeVisible();
    } else {
      await this.page.keyboard.press('Enter');
      await expect(first).toBeFocused();
    }
  }

  button(name: string | RegExp): ReturnType<Page['getByRole']> {
    return this.page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
  }

  heading(name: string): ReturnType<Page['getByRole']> {
    return this.page.getByRole('heading', { name, exact: true });
  }

  screen(): Promise<string> {
    return this.page.evaluate(() => window.sunward.state.get().screen);
  }

  /** Waits until the black disc is gone and the flight goes on. For the first three seconds the ship flies in by itself. */
  async inFlight(): Promise<void> {
    await this.page.waitForFunction(() => {
      const { screen, covered } = window.sunward.state.get();
      return screen === 'run' && !covered && (window.sunward.session?.world.time ?? 0) > 0.2;
    });
  }

  /** Reads something from the flight that is going on. */
  async ship(): Promise<{
    x: number;
    z: number;
    hull: number;
    shots: number;
    score: number;
    time: number;
    phase: string;
    waves: number;
  }> {
    return this.page.evaluate(() => {
      const w = window.sunward.session!.world;
      return {
        x: w.player.x,
        z: w.player.z,
        hull: w.player.hull,
        shots: w.stats.shots,
        score: w.score.points,
        time: w.time,
        phase: w.phase,
        waves: w.waveIndex,
      };
    });
  }

  /**
   * Lets the flight run many times faster. The rules, the display, the sound and the graphics all get
   * every single event, as in a normal flight. Without `pilot` nobody steers the ship.
   */
  async hurry(pilot: boolean, times = 30): Promise<void> {
    if (pilot) await this.addPilot();
    await this.page.evaluate(
      ([steer, n]) => {
        const { session } = window.sunward;
        const w = session!.world;
        const bot = steer ? new window.pilot.Bot(1) : null;
        const nobody: PlayerInput = {
          moveX: 0,
          moveZ: 0,
          target: null,
          fire: false,
          dash: false,
          nova: false,
          overdrive: false,
          pick: 0,
        };
        const step = (): void => {
          if (window.sunward.session !== session || w.finished) return;
          if (!session!.paused) for (let i = 0; i < n * 2 && !w.finished; i++) w.step(bot ? bot.think(w) : nobody);
          requestAnimationFrame(step);
        };
        step();
      },
      [pilot, times] as const,
    );
  }

  /** Skips the flight until the boss flies in. */
  async toBoss(): Promise<void> {
    await this.addPilot();
    await this.page.evaluate(() => {
      const w = window.sunward.session!.world;
      const bot = new window.pilot.Bot(1);
      for (let i = 0; w.phase !== 'boss'; i++) {
        w.step(bot.think(w));
        if (i % 64 === 0) w.drainEvents();
      }
      // Nobody has listened on the way, so the last checkpoint is written down here.
      if (w.checkpoint) window.sunward.session!['hooks'].saved(w.checkpoint);
    });
  }

  /** Skips the flight until the next three gates open, and puts these cards into them. */
  async toGates(cards: readonly Card[]): Promise<void> {
    await this.addPilot();
    await this.page.evaluate((offered) => {
      const w = window.sunward.session!.world;
      const bot = new window.pilot.Bot(1);
      while (!w.offer) {
        w.drainEvents();
        w.step(bot.think(w));
      }
      w.offer.cards = [...offered];
    }, cards);
    await expect(this.page.getByText(/^Fly through one gate/)).toBeVisible();
  }

  private async addPilot(): Promise<void> {
    await this.page.addScriptTag({ content: await (pilotCode ??= buildPilot()) });
  }

  /** The names of all shaders that were built since the last call. */
  newShaders(): Promise<string[]> {
    return this.page.evaluate(() => window.shaders.splice(0));
  }
}

export const test = base.extend<{ game: Game }>({
  game: async ({ page, isMobile }, use) => {
    const game = new Game(page, isMobile);
    await use(game);
    expect(game.problems, 'the console stays clean').toEqual([]);
  },
});

export { expect };

/** A pilot in the middle of the campaign. */
export const HALFWAY: Partial<Profile> = {
  salvage: 1240,
  owned: ['kestrel', 'mistral'],
  upgrades: { hull: 2, shield: 3, damage: 2, thrusters: 2 },
  sectors: {
    rime: { cleared: true, rank: 'A', score: 150_000, time: 170, difficulty: 'medium' },
    tempest: { cleared: true, rank: 'B', score: 171_000, time: 177, difficulty: 'medium' },
  },
  totals: { runs: 6, kills: 612, mines: 24, rocks: 211, bosses: 2, deaths: 9, grazes: 102, salvage: 3240, time: 2420 },
};

/** One sector left until the sun is free. */
export const NEARLY_DONE: Partial<Profile> = {
  ...HALFWAY,
  upgrades: { hull: 5, shield: 5, damage: 5, thrusters: 4 },
  sectors: {
    ...HALFWAY.sectors,
    foundry: { cleared: true, rank: 'B', score: 192_000, time: 184, difficulty: 'medium' },
    cinder: { cleared: true, rank: 'A', score: 213_000, time: 191, difficulty: 'medium' },
  },
};

/** The sun is free, and four sectors beyond it are cleared. Only the black hole is left. */
export const AT_THE_HOLE: Partial<Profile> = {
  ...NEARLY_DONE,
  finished: true,
  sectors: {
    ...NEARLY_DONE.sectors,
    corona: { cleared: true, rank: 'S', score: 288_000, time: 224, difficulty: 'medium' },
    wake: { cleared: true, rank: 'B', score: 301_000, time: 251, difficulty: 'medium' },
    beacon: { cleared: true, rank: 'C', score: 322_000, time: 262, difficulty: 'medium' },
    nest: { cleared: true, rank: 'A', score: 407_000, time: 271, difficulty: 'medium' },
    glass: { cleared: true, rank: 'B', score: 448_000, time: 284, difficulty: 'medium' },
  },
};
