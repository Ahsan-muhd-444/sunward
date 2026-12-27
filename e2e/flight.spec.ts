import { AT_THE_HOLE, expect, HALFWAY, NEARLY_DONE, test } from './game';

test('a first flight with the keyboard: steer, fire, dash, pause and go on', async ({ game, page }) => {
  await game.start();
  await page.keyboard.press('Enter');
  await expect(game.button('Launch')).toBeVisible();
  await game.button('Launch').click();
  await game.inFlight();
  await page.waitForFunction(() => window.sunward.session!.world.phase === 'fight');

  await expect(page.getByText('Fly', { exact: true })).toBeVisible();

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
  await game.start({ profile: { lesson: true, upgrades: { hull: 3, shield: 3, damage: 3 } } });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 11 }));
  await game.inFlight();
  await game.hurry(true);
  await expect(page.getByRole('heading', { name: /is free$/ })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('img', { name: /^Rank [SABCD]$/ })).toBeVisible();
  await expect(page.getByText('Tempest is open')).toBeVisible();
  await expect(page.getByText('Endless is open')).toBeVisible();

  await game.button('Next sector').click();
  await expect(game.button('Launch')).toBeEnabled();
  expect(await page.evaluate(() => window.sunward.state.get().sector)).toBe('tempest');
  const saved = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('sunward:profile')!) as {
        sectors: { rime?: { cleared: boolean } };
        salvage: number;
      },
  );
  expect(saved.sectors.rime?.cleared).toBe(true);
  expect(saved.salvage).toBeGreaterThan(300);
});

test('a lost flight shows how far it went, and the next try is one key away', async ({ game, page }) => {
  await game.start({ profile: { ...HALFWAY, upgrades: {}, difficulty: 'ace' } });
  await page.evaluate(() => window.sunward.launch({ sector: 'tempest', seed: 5 }));
  await game.inFlight();
  await game.hurry(false);
  await expect(game.heading('Shot down')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Your salvage is safe/)).toBeVisible();
  await expect(game.button('Try again')).toBeFocused();
  await page.keyboard.press('Enter');
  await game.inFlight();
  expect((await game.ship()).phase).toBe('intro');
});

test('the boss at the sun opens the film, and after the film the way goes on', async ({ game, page }) => {
  await game.start({ profile: NEARLY_DONE });
  await page.evaluate(() => window.sunward.launch({ sector: 'corona', seed: 4, difficulty: 'cadet' }));
  await game.inFlight();
  // The rules and the way back are the point here, not how well the autopilot flies.
  await page.evaluate(() => Object.assign(window.sunward.session!.world.player, { lives: 99 }));
  await game.hurry(true);
  await page.waitForFunction(() => window.sunward.state.get().screen === 'ending', null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');
  await expect(game.heading('The sun is free')).toBeVisible();
  await expect(page.getByText('Five more sectors wait beyond the sun.')).toBeVisible();

  // The chart turns to the other side of the sun, where the next flight is.
  await game.button('Beyond the sun').click();
  await expect(game.heading('The Wake')).toBeVisible();
  await expect(game.button('Launch')).toBeEnabled();
  await game.button('Around the sun').click();
  await expect(game.heading('Corona')).toBeVisible();
  await expect(game.button('Watch the ending again')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Eclipse' })).toBeEnabled();
});

test('the last boss of all brings the stars back, and the second film can be seen again', async ({ game, page }) => {
  await game.start({ profile: AT_THE_HOLE });
  await page.evaluate(() => window.sunward.launch({ sector: 'horizon', seed: 4, difficulty: 'cadet' }));
  await game.inFlight();
  await page.evaluate(() => Object.assign(window.sunward.session!.world.player, { lives: 99 }));
  await game.hurry(true);
  await page.waitForFunction(() => window.sunward.state.get().screen === 'ending', null, { timeout: 90_000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');
  await expect(game.heading('The stars are back')).toBeVisible();

  await game.button('Star chart').click();
  await expect(game.heading('Event Horizon')).toBeVisible();
  await game.button('Watch the ending again').click();
  await page.waitForFunction(() => window.sunward.state.get().screen === 'ending');
  await expect(page.getByText(/^Nyx fell/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(game.heading('Event Horizon')).toBeVisible();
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
