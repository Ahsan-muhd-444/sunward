import type { Page } from '@playwright/test';
import type { Profile } from '../src/game/profile';
import type { ShipId } from '../src/sim/types';
import { expect, type Game } from './game';
import type { Look } from './layout';

/** Ten flights with large numbers, so that the list of the best flights is full. */
export const FLIGHTS: Partial<Profile> = {
  scores: Array.from({ length: 10 }, (_, i) => ({
    score: 2_345_678 - i * 98_765,
    mode: i % 3 ? 'sector' : 'endless',
    sector: 'rime',
    wave: i % 3 ? 0 : 24,
    rank: i % 3 ? 'S' : null,
    ship: 'mistral',
    difficulty: 'eclipse',
    at: 1_790_000_000_000 - i * 86_400_000,
  })),
};

/** Waits until the black disc is gone and the new screen is there. */
const arrived = async (page: Page, screen: string): Promise<void> => {
  await page.waitForFunction((name) => {
    const a = window.sunward.state.get();
    return a.screen === name && !a.covered;
  }, screen);
};

/** Looks at a moment of the flight. Everything stands still meanwhile, so that every window sees the same. */
const freeze = async (page: Page, look: Look, name: string): Promise<void> => {
  const held = await page.evaluateHandle(() => {
    window.sunward.session!.paused = true;
    const running = document.getAnimations().filter((a) => a.playState === 'running');
    for (const a of running) a.pause();
    return running;
  });
  await look(name);
  await held.evaluate((running) => {
    for (const a of running) a.play();
    window.sunward.session!.paused = false;
  });
};

/** Puts everything on board that a ship can carry. The hints begin with the longest one. */
const fill = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const session = window.sunward.session!;
    const { player, score, stats } = session.world;
    const carried = { weapon: 'scatter', level: 5, missiles: 3, drones: 2, droneT: 99, nova: player.stats.novaMax };
    Object.assign(player, carried, { lives: 99, overdrive: 1 });
    score.points = 1_234_567;
    stats.salvage = 12_345;
    for (const step of ['move', 'fire', 'dash'] as const) session['lesson']!['left'].delete(step);
  });

/** Four notes at once. More never show up. */
const pickUp = (page: Page): Promise<void> =>
  page.evaluate(() => {
    for (const kind of ['life', 'missile', 'shield', 'power'] as const)
      window.sunward.session!.world.emit({ t: 'pickup', kind, x: 0, z: 0, value: 0, weapon: 'scatter' });
  });

/** Waits for a time after the start of the flight, in seconds. */
const flown = async (page: Page, seconds: number): Promise<void> => {
  await page.waitForFunction((t) => window.sunward.session!.world.time > t, seconds);
};

/** New achievements fly in for a few seconds, and in a small window they may cover something. */
const noAwards = (page: Page): Promise<void> =>
  page.evaluate(() => {
    while (window.sunward.state.get().awards.length > 0) window.sunward.awardSeen();
  });

/** Opens every menu once. Starts on the title and ends in the hangar. */
export const menus = async ({ page }: Game, look: Look): Promise<void> => {
  await look('the title');
  for (const id of ['settings', 'help'] as const) {
    await page.evaluate((overlay) => window.sunward.openOverlay(overlay), id);
    await look(id);
    await page.evaluate(() => window.sunward.back());
  }
  await page.evaluate(() => window.sunward.openRecords());
  await arrived(page, 'records');
  await look('the records');
  await page.evaluate(() => window.sunward.back());
  await arrived(page, 'title');

  await page.evaluate(() => window.sunward.openMap());
  await arrived(page, 'map');
  for (const sector of ['rime', 'tempest', 'foundry', 'cinder', 'corona'] as const) {
    await page.evaluate((id) => window.sunward.choose(id), sector);
    await look(`the star chart at ${sector}`);
  }
  await page.evaluate(() => window.sunward.choose('rime', true));
  await look('the star chart at endless');

  await page.evaluate(() => window.sunward.openHangar());
  await arrived(page, 'hangar');
  for (const ship of ['kestrel', 'mistral', 'bastion'] satisfies ShipId[]) {
    await page.evaluate((id) => window.sunward.viewShip(id), ship);
    await look(`the hangar with the ${ship}`);
  }
};

/** Flies. The boss in Cinder has the longest name of all. */
export const flights = async (game: Game, look: Look): Promise<void> => {
  const { page } = game;
  await page.evaluate(() => window.sunward.launch({ sector: 'cinder', seed: 11 }));
  await game.inFlight();
  await fill(page);
  await noAwards(page);
  await flown(page, 1.2);
  await freeze(page, look, 'the name of the place');
  await flown(page, 5.5);
  await pickUp(page);
  await expect(page.getByText('Overdrive slows the enemy')).toBeVisible();
  await page.waitForTimeout(400);
  await noAwards(page);
  await freeze(
    page,
    async (name) => {
      await look(`${name}, with a hint`);
      await page.evaluate(() => window.sunward.session!['lesson']!.stop());
      await look(name);
    },
    'the display in flight',
  );
  // The same one twice stays until somebody takes it away. On a touch screen it waits for the end of the radio message.
  await page.evaluate(() => window.sunward.state.set({ awards: ['loaded', 'loaded'] }));
  await expect(page.getByText('Fully loaded')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(900);
  await freeze(page, look, 'a new achievement in flight');
  await noAwards(page);
  await page.evaluate(() => window.sunward.pause());
  await look('the pause');
  await page.evaluate(() => window.sunward.openPhoto());
  await look('photo mode');
  await page.evaluate(() => {
    window.sunward.back();
    window.sunward.closeOverlay();
  });

  await game.toBoss();
  await noAwards(page);
  await page.waitForTimeout(2200);
  await freeze(page, look, 'the name of the boss');
  await page.waitForFunction(() => window.sunward.session!.world.phaseT > 7);
  await freeze(page, look, 'the fight with the boss');

  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 11 }));
  await game.inFlight();
  await game.hurry(true);
  await expect(page.getByText('Endless is open')).toBeVisible({ timeout: 60_000 });
  await noAwards(page);
  await look('a first win');
  await page.evaluate(() => window.sunward.launch({ sector: 'tempest', seed: 5 }));
  await game.inFlight();
  await game.hurry(false);
  await expect(game.heading('Shot down')).toBeVisible({ timeout: 60_000 });
  await noAwards(page);
  await look('a lost flight');
};

/** The film at the end, and the names after it. */
export const film = async ({ page }: Game, look: Look): Promise<void> => {
  await page.evaluate(() => window.sunward.openEnding());
  await arrived(page, 'ending');
  await page.waitForTimeout(1500);
  await look('the film');
  // Winds the film forward. Every picture is shorter than 20 seconds.
  const names = page.getByText('Thank you for flying');
  for (let i = 0; i < 10 && !(await names.isVisible()); i++) {
    await page.evaluate(() => {
      for (let t = 0; t < 20; t += 0.25) window.sunward.engine!.scene!.frame(0.25);
    });
    await page.waitForTimeout(700);
  }
  await expect(names).toBeVisible();
  await look('the names at the end');
};
