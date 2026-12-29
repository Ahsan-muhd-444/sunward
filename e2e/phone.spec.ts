import { expect, HALFWAY, test } from './game';

test('a flight with one finger', async ({ game, page }) => {
  await game.open({ profile: HALFWAY });
  await expect(page.getByText('Tap to start')).toBeVisible();
  await page.touchscreen.tap(420, 200);
  await game.button(/^Continue/).tap();
  await game.button('Launch').tap();
  await game.inFlight();
  await page.waitForFunction(() => window.sunward.session!.world.phase === 'fight');

  // Playwright can only tap, so the drag is sent to the browser directly.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', 300, 250);
  for (let x = 300; x <= 460; x += 16) await touch('touchMove', x, 250);
  await expect.poll(async () => (await game.ship()).x).toBeGreaterThan(5);
  // While a finger is down the ship fires on its own.
  await expect.poll(async () => (await game.ship()).shots).toBeGreaterThan(5);
  await touch('touchEnd');

  await expect(game.button('Dash')).toBeVisible();
  await expect(game.button('Nova')).toBeVisible();
  // A thumb in a hurry stays on the button. The browser takes that for a long press and sends no click.
  const { x, y, width, height } = (await game.button('Pause').boundingBox())!;
  await touch('touchStart', x + width / 2, y + height / 2);
  await page.waitForTimeout(900);
  await touch('touchEnd');
  await expect(game.heading('Paused')).toBeVisible();
  await game.button(/^Resume/).tap();
  await expect(game.heading('Paused')).toBeHidden();
});

test('a finger pulls the star chart to its other side', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await game.button(/^Continue/).tap();
  await expect(game.heading('Foundry')).toBeVisible();
  await page.waitForTimeout(400);
  const cdp = await page.context().newCDPSession(page);
  const pull = async (from: number, to: number): Promise<void> => {
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0): Promise<unknown> =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 190 }] });
    await touch('touchStart', from);
    for (let i = 1; i <= 8; i++) await touch('touchMove', from + ((to - from) * i) / 8);
    await touch('touchEnd');
  };
  await pull(560, 200);
  await expect(game.heading('The Wake')).toBeVisible();
  await page.waitForTimeout(1000);
  await pull(300, 660);
  await expect(game.heading('Foundry')).toBeVisible();
});

test('buttons are large enough for a thumb', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await game.button(/^Continue/).tap();
  await expect(game.button('Launch')).toBeVisible();
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-layer] button')]
      .map((b) => ({ name: b.getAttribute('aria-label') ?? b.textContent, box: b.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && (box.height < 24 || box.width < 24))
      .map(({ name, box }) => `${name} ${Math.round(box.width)}x${Math.round(box.height)}`),
  );
  expect(small).toEqual([]);
});

test('the first tap shows what an upgrade does, and the second one buys it', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.openHangar());
  const magnet = page.getByRole('button', { name: /^Salvage magnet/ });
  const owned = (): Promise<unknown> =>
    page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('sunward:profile-3')!);
      return { magnet: saved.upgrades.magnet ?? 0, salvage: saved.salvage };
    });
  await magnet.tap();
  await expect(page.getByText('Tap it again to buy it.')).toBeVisible();
  expect(await owned()).toEqual({ magnet: 0, salvage: 1240 });
  await magnet.tap();
  await expect.poll(owned).toEqual({ magnet: 1, salvage: 1150 });
});

test('the hangar on a phone: what one taps comes into view, and the start is always there', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  // The bar of the browser takes a strip of the screen, and the second row does not fit any more.
  await page.setViewportSize({ width: 844, height: 360 });
  await page.evaluate(() => window.sunward.openHangar());
  await page.waitForFunction(() => !window.sunward.state.get().covered);
  const upgrade = page.getByRole('button', { name: /^Barrel cooling/ });
  /** A point on the button, from its upper edge (0) to its lower edge (1), and whether a finger would hit it there. */
  const at = (y: number): Promise<{ x: number; y: number; free: boolean }> =>
    upgrade.evaluate((el, part) => {
      const box = el.getBoundingClientRect();
      const point = { x: box.left + box.width / 2, y: box.top + box.height * part };
      return { ...point, free: el.contains(document.elementFromPoint(point.x, point.y)) };
    }, y);
  const height = (): Promise<number> =>
    page.locator('[class*="_detail_"]').evaluate((el) => el.getBoundingClientRect().height);
  const before = await height();
  // Its price is still behind the description. A tap by Playwright would scroll first, a finger does not.
  const [top, price] = [await at(0.3), await at(0.95)];
  expect([top.free, price.free]).toEqual([true, false]);
  await page.touchscreen.tap(top.x, top.y);
  await expect(page.getByText('Tap it again to buy it.')).toBeVisible();
  await expect.poll(async () => (await at(0.95)).free).toBe(true);
  // If the description grew with its text, everything above it would jump away from the finger.
  expect(await height()).toBe(before);
  const middle = await at(0.5);
  await page.touchscreen.tap(middle.x, middle.y);
  await expect(page.getByRole('button', { name: /^Barrel cooling, level 1/ })).toBeVisible();

  await expect(game.button('Launch')).toBeInViewport({ ratio: 1 });
  await game.button('Launch').tap();
  await game.inFlight();
});

test('an upright phone is asked to turn', async ({ game, page }) => {
  await game.open({ profile: HALFWAY });
  await expect(page.getByText('Turn your phone sideways')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Turn your phone sideways')).toBeVisible();
});
