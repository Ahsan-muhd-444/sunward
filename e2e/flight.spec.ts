import { LESSON_ORDER } from '../src/content/lessons';
import { AT_THE_HOLE, expect, HALFWAY, NEARLY_DONE, test } from './game';

test('the first flight teaches, and nothing attacks until it was tried', async ({ game, page }) => {
  await game.start();
  await page.keyboard.press('Enter');
  await expect(game.button('Launch')).toBeVisible();
  await game.button('Launch').click();
  await game.inFlight();
  await expect(page.getByText('Fly to the lights')).toBeVisible();
  await expect(page.locator('kbd[data-key]')).toHaveText(['W', 'A', 'S', 'D']);
  await page.keyboard.down('a');
  await expect(page.locator('kbd[data-down]')).toHaveText(['A']);
  await page.keyboard.up('a');

  /** Where the things of a lesson stand on the screen. */
  const targets = (kind: 'pickups' | 'rocks'): Promise<{ x: number; y: number }[]> =>
    page.evaluate((from) => {
      const { engine, session } = window.sunward;
      const { camera } = engine!.stage;
      const all: { x: number; y: number }[] = [];
      const add = (it: { x: number; z: number }, z: number): void => {
        const p = camera.position.clone().set(it.x, 0, z).project(camera);
        all.push({ x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight });
      };
      const { pickups, rocks } = session!.world;
      if (from === 'pickups') pickups.forEach((it) => it.stays && add(it, it.z));
      // The gun fires straight ahead.
      else rocks.forEach((it) => Math.abs(it.vz) < 0.01 && add(it, 2));
      return all;
    }, kind);

  for (let left = 3; left > 0; left--) {
    const [light] = await targets('pickups');
    await page.mouse.move(light!.x, light!.y, { steps: 6 });
    await expect.poll(async () => (await targets('pickups')).length).toBe(left - 1);
  }

  await expect(page.getByText('Hold it to shoot the rocks')).toBeVisible();
  // The prompt names the button of the device in use.
  await expect(page.locator('kbd[data-key]')).toHaveText(['Left button']);
  expect((await game.ship()).waves).toBe(0);
  await page.mouse.down();
  for (let left = 3; left > 0; left--) {
    // The camera follows the ship, so the place below the rock wanders on the screen.
    await expect
      .poll(async () => {
        const rocks = await targets('rocks');
        if (rocks.length >= left) await page.mouse.move(rocks[0]!.x, rocks[0]!.y);
        return rocks.length;
      })
      .toBeLessThan(left);
    left = (await targets('rocks')).length + 1;
  }
  await page.mouse.up();
  await expect.poll(async () => (await game.ship()).waves).toBe(1);
  await expect(page.getByText('Hold it to shoot the rocks')).toBeHidden();

  // Both lessons are over for good, even if the window is closed right now.
  const learned = (): Promise<string[]> =>
    page.evaluate(() => (JSON.parse(localStorage.getItem('sunward:profile-3')!) as { learned: string[] }).learned);
  expect(await learned()).toEqual(['move', 'fire']);

  // Somebody who has flown before goes straight on.
  await page.keyboard.press('Escape');
  await game.button(/^Skip lessons/).click();
  await expect(game.heading('Paused')).toBeHidden();
  expect((await learned()).toSorted()).toEqual([...LESSON_ORDER].toSorted());
});

test('steer, fire, pause and go on with the keyboard', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
  await game.inFlight();
  await page.waitForFunction(() => window.sunward.session!.world.phase === 'fight');

  const from = await game.ship();
  await page.keyboard.down('d');
  await page.keyboard.down('Space');
  await expect.poll(async () => (await game.ship()).x).toBeGreaterThan(from.x + 5);
  await page.keyboard.up('d');
  await expect.poll(async () => (await game.ship()).shots).toBeGreaterThan(5);
  await page.keyboard.up('Space');

  await page.keyboard.press('Escape');
  await expect(game.heading('Paused')).toBeVisible();
  const still = (await game.ship()).time;
  await page.waitForTimeout(500);
  expect((await game.ship()).time).toBe(still);
  await page.keyboard.press('Enter');
  await expect(game.heading('Paused')).toBeHidden();
  await expect.poll(async () => (await game.ship()).time).toBeGreaterThan(still + 0.3);
});

test('the ship follows the mouse', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
  await game.inFlight();
  await page.waitForFunction(() => window.sunward.session!.world.phase === 'fight');
  await page.mouse.move(640, 500);
  await page.mouse.move(960, 480, { steps: 12 });
  await expect.poll(async () => (await game.ship()).x).toBeGreaterThan(5);
  await page.mouse.move(320, 480, { steps: 12 });
  await expect.poll(async () => (await game.ship()).x).toBeLessThan(-5);
  const { shots } = await game.ship();
  await page.mouse.down();
  await expect.poll(async () => (await game.ship()).shots).toBeGreaterThan(shots + 5);
  await page.mouse.up();
  // The display names the buttons of the device that is in use.
  await expect(page.getByText('Middle button')).toBeVisible();
  await page.keyboard.press('d');
  await expect(page.getByText('Middle button')).toBeHidden();
});

test('a gauge turns see-through while the ship is behind it', async ({ game, page }) => {
  // In a small window the ship can fly into the corners.
  await page.setViewportSize({ width: 800, height: 600 });
  await game.start({ profile: HALFWAY, settings: { hudScale: 1.3 } });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
  await game.inFlight();
  await page.waitForFunction(() => window.sunward.session!.world.phase === 'fight');
  const light = (part: string): Promise<number> =>
    page.locator(`[class*="_${part}_"]`).evaluate((el) => Number(getComputedStyle(el).opacity));

  await page.mouse.move(400, 420);
  await expect.poll(() => light('vitals')).toBe(1);
  await page.mouse.move(60, 520, { steps: 12 });
  await expect.poll(() => light('vitals')).toBeLessThan(0.5);
  await expect(page.locator('[class*="_vitals_"]')).toHaveAttribute('data-back', 'ship');
  expect(await light('weapons')).toBe(1);
  await page.mouse.move(740, 520, { steps: 12 });
  await expect.poll(() => light('weapons')).toBeLessThan(0.5);
  await expect.poll(() => light('vitals')).toBe(1);
});

test('a message turns see-through while something dangerous is behind it', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
  await game.inFlight();
  await page.waitForFunction(() => window.sunward.session!.world.phase === 'fight');
  await page.evaluate(() => {
    const { session, state } = window.sunward;
    const { world } = session!;
    session!.paused = true;
    for (const pool of [world.hostile, world.rocks, world.enemies, world.beams]) pool.clear();
    state.set({ awards: ['loaded'] });
  });
  const card = page.getByRole('status').filter({ hasText: 'Fully loaded' });
  await expect(card).toBeInViewport({ ratio: 0.95 });
  await expect(card).not.toHaveAttribute('data-back');

  // A shot right behind the middle of the card.
  await card.evaluate((el) => {
    const { engine, session } = window.sunward;
    const { camera } = engine!.stage;
    const box = el.getBoundingClientRect();
    const eye = camera.position;
    const way = eye
      .clone()
      .set((box.left + box.right) / innerWidth - 1, 1 - (box.top + box.bottom) / innerHeight, 0.5)
      .unproject(camera)
      .sub(eye);
    const far = -eye.y / way.y;
    session!.world.shootHostile('orb', eye.x + way.x * far, eye.z + way.z * far, Math.PI, 8);
  });
  await expect(card).toHaveAttribute('data-back', 'danger');
  await page.evaluate(() => window.sunward.session!.world.hostile.clear());
  await expect(card).not.toHaveAttribute('data-back');
});

test('the game waits when the window is no longer in front', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
  await game.inFlight();
  await page.evaluate(() => {
    document.hasFocus = () => false;
    window.dispatchEvent(new Event('blur'));
  });
  await expect(game.heading('Paused')).toBeVisible();
});

test('leaving a flight asks twice and keeps the salvage', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
  await game.inFlight();
  await page.evaluate(() => {
    window.sunward.session!.world.stats.salvage = 55;
  });
  await page.keyboard.press('p');
  await game.button(/^Leave flight/).click();
  await expect(game.button(/^Really leave/)).toBeVisible();
  await game.button(/^Really leave/).click();
  await expect(game.button('Launch')).toBeVisible();
  await expect(page.getByTitle(/^Salvage/)).toHaveText(/^1\s295$/);
});

test('a sector from the first wave to the result, which opens the next one', async ({ game, page }) => {
  await game.start({ profile: { learned: [...LESSON_ORDER], upgrades: { hull: 3, shield: 3, damage: 3 } } });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 11 }));
  await game.inFlight();
  await game.hurry(true);
  // The letter comes before the points.
  await expect(game.heading('A lamp in wool')).toBeVisible({ timeout: 60_000 });
  await game.button('Continue').click();
  await expect(page.getByRole('heading', { name: /is free$/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Rank [SABCD]$/ })).toBeVisible();
  await expect(page.getByText('Tempest is open')).toBeVisible();
  await expect(page.getByText('Endless is open')).toBeVisible();

  await game.button('Next sector').click();
  await expect(game.button('Launch')).toBeEnabled();
  expect(await page.evaluate(() => window.sunward.state.get().sector)).toBe('tempest');
  const saved = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('sunward:profile-3')!) as {
        sectors: { rime?: { cleared: boolean } };
        salvage: number;
      },
  );
  expect(saved.sectors.rime?.cleared).toBe(true);
  expect(saved.salvage).toBeGreaterThan(300);
});

test('a lost flight says what it was, and the next try is one key away', async ({ game, page }) => {
  await game.start({ profile: { ...HALFWAY, upgrades: {}, difficulty: 'hard' } });
  await page.evaluate(() => window.sunward.launch({ sector: 'tempest', seed: 5 }));
  await game.inFlight();
  await game.hurry(false);
  await expect(game.heading('Shot down')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/^You made it to wave \d+ of 10/)).toBeVisible();
  await expect(game.heading('What hit you')).toBeVisible();
  await expect(game.button('Try again')).toBeFocused();
  await page.keyboard.press('Enter');
  await game.inFlight();
  expect((await game.ship()).phase).toBe('intro');
});

test('who loses behind a checkpoint goes on there, with a spare ship', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.launch({ sector: 'foundry', seed: 5 }));
  await game.inFlight();
  await game.toBoss();
  const { waves, ships } = await page.evaluate(() => {
    const { player, waveIndex } = window.sunward.session!.world;
    return { waves: waveIndex, ships: player.lives };
  });
  await page.evaluate(() =>
    Object.assign(window.sunward.session!.world.player, { lives: 0, hull: 1, shield: 0, nova: 0 }),
  );
  await game.hurry(false);
  await expect(game.heading('Shot down')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/^Anvil had \d+% left/)).toBeVisible();
  await expect(page.getByText('A spare ship is waiting')).toBeVisible();
  await expect(game.button('Go on from the boss')).toBeFocused();
  await page.keyboard.press('Enter');
  await game.inFlight();
  const now = await page.evaluate(() => {
    const { player, waveIndex } = window.sunward.session!.world;
    return { waves: waveIndex, ships: player.lives };
  });
  expect(now).toEqual({ waves, ships: ships + 1 });
});

test('the fire key that is still down when a flight ends presses no button', async ({ game, page }) => {
  await game.start({ profile: { ...HALFWAY, upgrades: {}, difficulty: 'hard' } });
  await page.evaluate(() => window.sunward.launch({ sector: 'tempest', seed: 5 }));
  await game.inFlight();
  await page.keyboard.down('Space');
  await game.hurry(false);
  await expect(game.heading('Shot down')).toBeVisible({ timeout: 60_000 });
  await expect(game.button('Try again')).toBeFocused();
  // A key that stays down repeats itself.
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await page.waitForTimeout(600);
  await expect(game.heading('Shot down')).toBeVisible();
  await page.keyboard.press('Space');
  await game.inFlight();
});

test('the boss at the sun opens the film, and after the film the way goes on', async ({ game, page }) => {
  await game.start({ profile: NEARLY_DONE });
  await page.evaluate(() => window.sunward.launch({ sector: 'corona', seed: 4, difficulty: 'easy' }));
  await game.inFlight();
  // The rules and the way back are the point here, not how well the autopilot flies.
  await page.evaluate(() => Object.assign(window.sunward.session!.world.player, { lives: 99 }));
  await game.hurry(true);
  await page.waitForFunction(() => window.sunward.state.get().screen === 'ending', null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');
  await expect(game.heading('A label')).toBeVisible();
  await game.button('Continue').click();
  await expect(game.heading('The sun is free')).toBeVisible();
  await expect(page.getByText('Five more sectors wait beyond the sun.')).toBeVisible();

  // The chart turns to the other side of the sun, where the next flight is.
  await game.button('Beyond the sun').click();
  await expect(game.heading('The Wake')).toBeVisible();
  await expect(game.button('Launch')).toBeEnabled();
  await game.button('Around the sun').click();
  await expect(game.heading('Corona')).toBeVisible();
  await expect(game.button('Watch the ending again')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Hard' })).toBeEnabled();
});

test('the last boss of all brings the stars back, and the second film can be seen again', async ({ game, page }) => {
  await game.start({ profile: AT_THE_HOLE });
  await page.evaluate(() => window.sunward.launch({ sector: 'horizon', seed: 4, difficulty: 'easy' }));
  await game.inFlight();
  await page.evaluate(() => Object.assign(window.sunward.session!.world.player, { lives: 99 }));
  await game.hurry(true);
  // The last letter asks something, and there is no way around the answer.
  await expect(game.heading('A room')).toBeVisible({ timeout: 90_000 });
  await expect(game.button('Continue')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(game.heading('A room')).toBeVisible();
  await game.button('Open the lamp').click();
  await page.waitForFunction(() => window.sunward.state.get().screen === 'ending', null, { timeout: 90_000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');
  await expect(game.heading('The stars are back')).toBeVisible();

  await game.button('Star chart').click();
  await expect(game.heading('Event Horizon')).toBeVisible();
  await game.button('Watch the ending again').click();
  await page.waitForFunction(() => window.sunward.state.get().screen === 'ending');
  await expect(page.getByText(/^You opened the lamp/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(game.heading('Event Horizon')).toBeVisible();
});

test('the flight of the day has a rule of its own and changes nothing in the story', async ({ game, page }) => {
  await game.start({ profile: NEARLY_DONE });
  await game.button(/^Flight of the day/).click();
  await game.inFlight();
  const flight = await page.evaluate(() => {
    const { setup } = window.sunward.session!;
    return { daily: setup.daily, twist: setup.twist };
  });
  expect(flight.daily).toBeGreaterThan(20260000);
  expect(flight.twist).toBeTruthy();
  await game.hurry(false);
  await expect(game.heading('Shot down')).toBeVisible({ timeout: 60_000 });
  // The way back is the same flight from the start, never a checkpoint.
  await expect(page.getByText(/^Go on from/)).toBeHidden();
  expect(await page.evaluate(() => window.sunward.state.get().result!.daily)).toBe(true);
});

test('endless mode travels on after every boss', async ({ game, page }) => {
  await game.start({ profile: { ...NEARLY_DONE, ship: 'mistral' } });
  await game.button(/^Continue/).click();
  await game.button('Endless').click();
  await game.button('Launch').click();
  await game.inFlight();
  const first = await page.evaluate(() => window.sunward.engine!.view.place);
  await game.hurry(true, 45);
  await page.waitForFunction(
    (place) => window.sunward.session!.world.waveIndex > 5 && window.sunward.engine!.view.place !== place,
    first,
    { timeout: 60_000 },
  );
});

test('photo mode freezes the scene and saves a picture', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
  await game.inFlight();
  await page.keyboard.press('Escape');
  await game.button(/^Photo mode/).click();
  await expect(game.button('Take picture')).toBeFocused();
  const { time } = await game.ship();
  const saving = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  const file = await saving;
  expect(file.suggestedFilename()).toMatch(/^sunward-.*\.png$/);
  expect((await game.ship()).time).toBe(time);
  await page.keyboard.press('Escape');
  await expect(game.heading('Paused')).toBeVisible();
});
