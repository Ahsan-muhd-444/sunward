import type { Page } from '@playwright/test';
import { expect, HALFWAY, test } from './game';

/**
 * Playwright can only tap, so a swipe is sent to the browser directly. It takes as long as one of a real finger: after a
 * much faster one the browser ignores the next tap.
 */
const swipe = async (page: Page, x: number, from: number, to: number): Promise<void> => {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y = 0): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', from);
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', from + ((to - from) * i) / 8);
    await page.waitForTimeout(30);
  }
  await touch('touchEnd');
};

test('Android: the first tap fills the whole screen, and the next flight does it again', async ({ game, page }) => {
  game.inWindow = false;
  await page.addInitScript(() => {
    const asked: string[] = [];
    Object.assign(window, { asked });
    // A browser without a real screen cannot turn, so it is enough that it was asked.
    ScreenOrientation.prototype.lock = (to: string) => Promise.resolve(void asked.push(to));
  });
  const full = (): Promise<boolean> => page.evaluate(() => document.fullscreenElement !== null);
  await game.open({ profile: HALFWAY });
  expect(await full()).toBe(false);
  await page.touchscreen.tap(420, 200);
  await expect.poll(full).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as unknown as { asked: string[] }).asked)).toEqual(['landscape']);
  // The gesture of the phone that leaves full screen.
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(full).toBe(false);
  await game.button(/^Continue/).tap();
  await game.button('Launch').tap();
  await game.inFlight();
  expect(await full()).toBe(true);
});

test('Android: who leaves it with the button is left alone', async ({ game, page }) => {
  game.inWindow = false;
  const full = (): Promise<boolean> => page.evaluate(() => document.fullscreenElement !== null);
  await game.start({ profile: HALFWAY });
  await expect.poll(full).toBe(true);
  await game.button('Leave full screen').tap();
  await expect.poll(full).toBe(false);
  await game.button(/^Continue/).tap();
  await game.button('Launch').tap();
  await game.inFlight();
  expect(await full()).toBe(false);
});

test.describe('iPhone', () => {
  const [WIDE, HIGH, BARS] = [852, 393, 100];
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
    viewport: { width: WIDE, height: HIGH - BARS },
  });
  test.beforeEach(({ page }) =>
    page.addInitScript(
      ([width, height]) => {
        Object.defineProperty(document, 'fullscreenEnabled', { get: () => false });
        // An iPhone always gives the sizes of a phone that is held upright. Playwright would change them with the window.
        Object.defineProperty(screen, 'width', { get: () => height });
        Object.defineProperty(screen, 'height', { get: () => width });
      },
      [WIDE, HIGH] as const,
    ),
  );
  /** How far the page has been scrolled, once it has come to rest. A swipe rolls on for a moment. */
  const place = async (page: Page): Promise<number> => {
    let [last, now] = [-1, 0];
    while (now !== last) {
      last = now;
      await page.waitForTimeout(250);
      now = await page.evaluate(() => Math.round(scrollY));
    }
    return now;
  };

  test('a swipe hides the bars of Safari, and then the page stays where it is', async ({ game, page }) => {
    await game.open({ profile: HALFWAY });
    await page.touchscreen.tap(420, 150);
    await expect(page.getByText('Swipe up')).toBeVisible();
    await swipe(page, 300, 240, 60);
    expect(await place(page)).toBeGreaterThan(100);
    // This is what Safari does after it.
    await page.setViewportSize({ width: WIDE, height: HIGH });
    await expect(page.getByText('Swipe up')).toBeHidden();
    await expect(game.button(/^Continue/)).toBeVisible();
    // Neither a finger on a menu nor one that steers the ship moves the page back to its start.
    const there = await place(page);
    await swipe(page, 120, 120, 330);
    await game.button(/^Continue/).tap();
    await game.button('Launch').tap();
    await game.inFlight();
    await swipe(page, 500, 120, 330);
    expect(await place(page)).toBe(there);
    // The picture still fills the screen, and nothing has moved with the page.
    expect(
      await page.evaluate(() => {
        const { top, width, height } = document.getElementById('stage')!.getBoundingClientRect();
        return [top, width, height];
      }),
    ).toEqual([0, WIDE, HIGH]);
  });

  test('the bars come back in a flight: nothing covers it, and the break asks again', async ({ game, page }) => {
    await page.setViewportSize({ width: WIDE, height: HIGH });
    await game.start({ profile: HALFWAY });
    await game.button(/^Continue/).tap();
    await game.button('Launch').tap();
    await game.inFlight();
    await page.setViewportSize({ width: WIDE, height: HIGH - BARS });
    await page.waitForTimeout(300);
    await expect(page.getByText('Swipe up')).toBeHidden();
    await page.evaluate(() => window.sunward.pause());
    await expect(page.getByText('Swipe up')).toBeVisible();
    await page.setViewportSize({ width: WIDE, height: HIGH });
    await expect(page.getByText('Swipe up')).toBeHidden();
    await expect(game.button(/^(Resume|Go on|Continue)/)).toBeVisible();
  });

  test('where the swipe does nothing, the note explains the home screen, and one can go on', async ({ game, page }) => {
    await game.open({ profile: HALFWAY });
    await page.touchscreen.tap(420, 150);
    await expect(page.getByText('Swipe up')).toBeVisible();
    await swipe(page, 300, 240, 60);
    await expect(page.getByText(/Add to Home Screen/)).toBeVisible();
    await game.button('Play with the bar').tap();
    await expect(page.getByText(/Add to Home Screen/)).toBeHidden();
    await game.button(/^Continue/).tap();
    await expect(game.button('Launch')).toBeVisible();
  });
});
