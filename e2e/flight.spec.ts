import { expect, HALFWAY, NEARLY_DONE, test } from './game';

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
  expect(await light('weapons')).toBe(1);
  await page.mouse.move(740, 520, { steps: 12 });
  await expect.poll(() => light('weapons')).toBeLessThan(0.5);
  await expect.poll(() => light('vitals')).toBe(1);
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

test('the last boss opens the film, and the film ends on the result', async ({ game, page }) => {
  await game.start({ profile: NEARLY_DONE });
  await page.evaluate(() => window.sunward.launch({ sector: 'corona', seed: 4, difficulty: 'cadet' }));
  await game.inFlight();
  await game.hurry(true);
  await page.waitForFunction(() => window.sunward.state.get().screen === 'ending', null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: /is free$/ })).toBeVisible();
  await game.button('Star chart').click();
  await game.button(/^Corona/).click();
  await expect(game.button('Watch the ending again')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Eclipse' })).toBeEnabled();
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
