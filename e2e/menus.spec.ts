import { expect, HALFWAY, test } from './game';

test('any key opens the title, and music starts', async ({ game, page }) => {
  await game.start();
  await expect(page).toHaveTitle('Sunward');
  await expect(game.heading('Sunward')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.sunward.engine!.sound.player.level()), { message: 'something can be heard' })
    .toBeGreaterThan(0.005);
});

test('every screen can be reached with the keyboard alone', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  const press = async (...keys: string[]): Promise<void> => {
    for (const key of keys) await page.keyboard.press(key);
  };

  // Down the menu: Continue, Hangar, Records, How to fly, Settings.
  await expect(game.button(/^Continue/)).toBeFocused();
  await press('ArrowDown', 'ArrowDown');
  await expect(game.button(/^Records/)).toBeFocused();
  await press('Enter');
  await expect(game.heading('Best flights')).toBeVisible();
  await press('Escape');

  await expect(game.button(/^Continue/)).toBeFocused();
  await press('ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter');
  await expect(game.heading('How to fly')).toBeVisible();
  await press('Escape');
  // A window gives the focus back to where it came from.
  await expect(game.button(/^How to fly/)).toBeFocused();
  await press('ArrowDown', 'Enter');
  await expect(game.heading('Settings')).toBeVisible();
  await press('Escape');

  await expect(game.button(/^Settings/)).toBeFocused();
  await press('ArrowUp', 'ArrowUp', 'ArrowUp');
  await expect(game.button(/^Hangar/)).toBeFocused();
  await press('Enter');
  await expect(page.getByRole('radiogroup', { name: 'Ship' })).toBeVisible();
  await page.waitForFunction(() => !window.sunward.state.get().covered);
  await press('Escape');
  await expect(game.button('Launch')).toBeVisible();
});

test('the arrow keys also move a page that has nothing to press', async ({ game, page }) => {
  await page.setViewportSize({ width: 1280, height: 585 });
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.openRecords());
  const [first, last] = [game.heading('Best flights'), page.getByText('Take a picture in photo mode')];
  await expect(first).toBeInViewport();
  await expect(last).not.toBeInViewport();
  for (const [key, goal] of [
    ['ArrowDown', last],
    ['ArrowUp', first],
  ] as const)
    await expect(async () => {
      await page.keyboard.press(key);
      await expect(goal).toBeInViewport({ timeout: 300 });
    }).toPass({ timeout: 10_000 });
});

test('the star chart: arrow keys fly from planet to planet', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.keyboard.press('Enter');
  // The chart opens on the first sector that is not cleared yet.
  await expect(game.button('Foundry')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(game.button('Tempest')).toBeFocused();
  await expect(game.heading('Tempest')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(game.button('Rime Belt')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(game.button('Cinder, locked')).toBeFocused();
  await expect(game.button('Locked')).toBeDisabled();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(game.button('Launch')).toBeFocused();
  await page.keyboard.press('Enter');
  await game.inFlight();
});

test('a sector that is still closed cannot be started', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await game.button(/^Continue/).click();
  const stop = game.button(/, locked$/).last();
  await stop.click();
  await expect(game.button('Locked')).toBeDisabled();
  await stop.dblclick();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  expect(await game.screen()).toBe('map');
});

test('the hangar: buy, choose a weapon, change the ship, and find it all again after a restart', async ({
  game,
  page,
}) => {
  await game.start({ profile: HALFWAY });
  await game.button(/^Hangar/).click();
  await page.waitForFunction(
    () => window.sunward.state.get().screen === 'hangar' && !window.sunward.state.get().covered,
  );

  const saved = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('sunward:profile')!) as {
          salvage: number;
          ship: string;
          upgrades: Record<string, number>;
          weapons: Record<string, string>;
        },
    );
  const before = 1240;
  const hull = page.getByRole('button', { name: /, level 2 of 5, next level costs/ }).first();
  const cost = Number(/costs (\d+)/.exec((await hull.getAttribute('aria-label'))!)![1]);
  await hull.click();
  await expect.poll(async () => (await saved()).salvage).toBe(before - cost);
  await expect(page.getByRole('button', { name: /, level 3 of 5/ }).first()).toBeVisible();

  await page.getByRole('radiogroup', { name: 'Ship' }).getByRole('radio', { name: 'Mistral' }).click();
  await page.getByRole('radiogroup', { name: 'First weapon' }).getByRole('radio', { name: /Lance/ }).click();
  await expect.poll(async () => (await saved()).weapons.mistral).toBe('lance');

  await page.reload();
  await game.loaded();
  await page.keyboard.press('Enter');
  await game.button(/^Hangar/).click();
  await expect(page.getByRole('radiogroup', { name: 'Ship' }).getByRole('radio', { name: 'Mistral' })).toBeChecked();
  await expect(
    page.getByRole('radiogroup', { name: 'First weapon' }).getByRole('radio', { name: /Lance/ }),
  ).toBeChecked();
  expect((await saved()).salvage).toBe(before - cost);
});

test('settings work at once and are remembered', async ({ game, page }) => {
  await game.start();
  await game.button(/^Settings/).click();
  await page.getByRole('radiogroup', { name: 'Quality' }).getByRole('radio', { name: 'Low' }).click();
  await page.getByRole('radiogroup', { name: 'Camera' }).getByRole('radio', { name: 'Chase' }).click();
  await page.getByRole('switch', { name: /Fire on its own/ }).click();
  await page.getByLabel('Music').focus();
  await page.keyboard.press('ArrowLeft');
  expect(await page.evaluate(() => window.sunward.engine!.quality.id)).toBe('low');

  // A new key for the nova. The old owner of that key gets the old key.
  await game.button(/^Nova, first key/).click();
  await page.keyboard.press('q');
  await expect(game.button('Nova, first key: Q')).toBeVisible();
  await expect(game.button('Overdrive, first key: E')).toBeVisible();

  await page.reload();
  await game.loaded();
  await page.keyboard.press('Enter');
  await game.button(/^Settings/).click();
  await expect(page.getByRole('radiogroup', { name: 'Quality' }).getByRole('radio', { name: 'Low' })).toBeChecked();
  await expect(page.getByRole('radiogroup', { name: 'Camera' }).getByRole('radio', { name: 'Chase' })).toBeChecked();
  await expect(page.getByRole('switch', { name: /Fire on its own/ })).toBeChecked();
  await expect(page.getByLabel('Music')).toHaveValue('0.7');
  await expect(game.button('Nova, first key: Q')).toBeVisible();
});

test('a damaged save does not stop the game', async ({ game, page }) => {
  await game.start('{"salvage": "many", "ship": 7, "sectors": [1, 2], "scores": {}');
  await game.button(/^Start/).click();
  await expect(game.button('Launch')).toBeEnabled();
  expect(await page.evaluate(() => window.sunward.state.get().sector)).toBe('rime');
});

test('the display can be small or large without anything leaving the screen', async ({ game, page }) => {
  for (const hudScale of [0.8, 1.3]) {
    if (hudScale === 0.8) await game.start({ profile: HALFWAY, settings: { hudScale } });
    else {
      await page.evaluate((scale) => {
        localStorage.setItem('sunward:settings', JSON.stringify({ hudScale: scale }));
      }, hudScale);
      await page.reload();
      await game.loaded();
      await page.keyboard.press('Enter');
    }
    await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
    await game.inFlight();
    await page.waitForTimeout(800);
    const outside = await page.evaluate(() => {
      const wide = innerWidth;
      const high = innerHeight;
      return [...document.querySelectorAll<HTMLElement>('#root *')]
        .filter(
          (e) =>
            e.checkVisibility({ opacityProperty: true }) && e.childElementCount === 0 && e.textContent!.trim() !== '',
        )
        .map((e) => ({ text: e.textContent!, box: e.getBoundingClientRect() }))
        .filter(({ box }) => box.width > 0 && (box.left < 0 || box.top < 0 || box.right > wide || box.bottom > high))
        .map(({ text }) => text);
    });
    expect(outside, `at ${hudScale}`).toEqual([]);
  }
});
