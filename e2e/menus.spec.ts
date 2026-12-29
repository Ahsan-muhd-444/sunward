import { AT_THE_HOLE, expect, HALFWAY, test } from './game';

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

  // Down the menu: Continue, Flight of the day, Hangar, Records, How to fly, Settings.
  await expect(game.button(/^Continue/)).toBeFocused();
  await press('ArrowDown', 'ArrowDown', 'ArrowDown');
  await expect(game.button(/^Records/)).toBeFocused();
  await press('Enter');
  await expect(game.heading('Best flights')).toBeVisible();
  await press('Escape');

  await expect(game.button(/^Continue/)).toBeFocused();
  await press('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter');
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
  // In a larger window everything can be seen at once.
  await page.setViewportSize({ width: 683, height: 633 });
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

test('the star chart has a second side, and the way there leads across the sun', async ({ game, page }) => {
  await game.start({ profile: AT_THE_HOLE });
  await page.keyboard.press('Enter');
  // It opens on the side where the next flight is.
  await expect(game.heading('Beyond the sun')).toBeVisible();
  await expect(game.button('Event Horizon')).toBeFocused();
  // With the arrow keys the sun is only one more step.
  for (const name of ['Glass Sea', 'The Nest', 'Beacon', 'The Wake', 'Corona', 'Cinder']) {
    await page.keyboard.press('ArrowLeft');
    await expect(game.button(name)).toBeFocused();
  }
  await expect(game.heading('Around the sun')).toBeVisible();
  for (const name of ['Corona', 'The Wake']) {
    await page.keyboard.press('ArrowRight');
    await expect(game.button(name)).toBeFocused();
  }

  // With the mouse there is a button on the sun, and the chart can be pulled over.
  const side = (): Promise<string> =>
    page.evaluate(() => document.querySelector('[data-view]')!.getAttribute('data-view')!);
  await game.button('Around the sun').click();
  await expect(game.heading('Corona')).toBeVisible();
  await expect.poll(side).toBe('sun');
  await page.waitForTimeout(1000);
  await page.mouse.move(900, 400);
  await page.mouse.down();
  await page.mouse.move(300, 410, { steps: 8 });
  await page.mouse.up();
  await expect.poll(side).toBe('hole');
  await expect(game.heading('Event Horizon')).toBeVisible();
});

test('before the sun is free one can only look at the other side', async ({ game }) => {
  await game.start({ profile: HALFWAY });
  await game.button(/^Continue/).click();
  await game.button('Beyond the sun').click();
  await expect(game.heading('The Wake')).toBeVisible();
  await expect(game.button('Locked')).toBeDisabled();
  await expect(game.button(/^(The Wake|Beacon|The Nest|Glass Sea|Event Horizon), locked$/)).toHaveCount(5);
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

test('the hangar: buy, choose a weapon, swap a power, change the ship, and find it all again after a restart', async ({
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
        JSON.parse(localStorage.getItem('sunward:profile-3')!) as {
          salvage: number;
          ship: string;
          upgrades: Record<string, number>;
          weapons: Record<string, string>;
          road: Record<string, { id: string }[]>;
        },
    );
  const before = 1240;
  const hull = page.getByRole('button', { name: /, level 2 of 5, next level costs/ }).first();
  const cost = Number(/costs (\d+)/.exec((await hull.getAttribute('aria-label'))!)![1]);
  await hull.click();
  await expect.poll(async () => (await saved()).salvage).toBe(before - cost);
  await expect(page.getByRole('button', { name: /, level 3 of 5/ }).first()).toBeVisible();

  await page.getByRole('radiogroup', { name: 'Ship' }).getByRole('radio', { name: 'Mistral' }).click();
  await page.getByRole('tab', { name: 'Power road' }).click();
  await page.getByRole('radiogroup', { name: 'First weapon' }).getByRole('radio', { name: /Lance/ }).click();
  await expect.poll(async () => (await saved()).weapons.mistral).toBe('lance');
  // The first power from the Rime Belt becomes another one.
  await page.getByRole('button', { name: 'Wing guns, from Rime Belt. Swap it' }).click();
  await page.getByRole('button', { name: 'Fire shots', exact: true }).click();
  await expect.poll(async () => (await saved()).road.rime![0]!.id).toBe('burn');
  await expect(page.getByRole('button', { name: 'Fire shots, from Rime Belt. Swap it' })).toBeVisible();

  await page.reload();
  await game.loaded();
  await page.keyboard.press('Enter');
  await game.button(/^Hangar/).click();
  await expect(page.getByRole('radiogroup', { name: 'Ship' }).getByRole('radio', { name: 'Mistral' })).toBeChecked();
  await page.getByRole('tab', { name: 'Power road' }).click();
  await expect(page.getByRole('button', { name: 'Fire shots, from Rime Belt. Swap it' })).toBeVisible();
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

test('who has played before version 3 starts at level 1 again, with the same settings', async ({ game, page }) => {
  await page.addInitScript(() => {
    if (localStorage.length > 0) return;
    const won = { cleared: true, rank: 'A', score: 98000, time: 171, difficulty: 'pilot' };
    localStorage.setItem('sunward:profile', JSON.stringify({ salvage: 2150, sectors: { rime: won, tempest: won } }));
    localStorage.setItem('sunward:settings', JSON.stringify({ hudScale: 1.2 }));
  });
  await game.start();
  await expect(game.button(/^Start.*Rime Belt/)).toBeVisible();
  await expect(game.button(/^Flight of the day/)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sunward:settings')!).hudScale)).toBe(1.2);
  expect(await page.evaluate(() => localStorage.getItem('sunward:profile'))).toContain('2150');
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
