import type { Page } from '@playwright/test';
import { expect, HALFWAY, test } from './game';

const BUTTONS = { a: 0, b: 1, x: 2, y: 3, rt: 7, menu: 9, up: 12, down: 13, left: 14, right: 15 } as const;

/** A gamepad that the test holds in its hands. */
const plugIn = async (
  page: Page,
): Promise<{
  tap: (b: keyof typeof BUTTONS) => Promise<void>;
  hold: (b: keyof typeof BUTTONS, on: boolean) => Promise<void>;
  stick: (x: number, y: number) => Promise<void>;
}> => {
  await page.addInitScript(() => {
    const pad = {
      id: 'Test pad',
      index: 0,
      connected: true,
      mapping: 'standard',
      timestamp: 0,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  const hold = (b: keyof typeof BUTTONS, on: boolean): Promise<void> =>
    page.evaluate(
      ([i, down]) => {
        (window as unknown as { pad: { buttons: { pressed: boolean }[] } }).pad.buttons[i]!.pressed = down;
      },
      [BUTTONS[b], on] as const,
    );
  /** The game looks at the gamepad once per picture, so a press has to last for a few of them. */
  const pictures = (): Promise<void> =>
    page.evaluate(async () => {
      for (let i = 0; i < 6; i++) await new Promise((next) => requestAnimationFrame(next));
    });
  return {
    hold,
    tap: async (b) => {
      await hold(b, true);
      await pictures();
      await hold(b, false);
      await pictures();
    },
    stick: (x, y) =>
      page.evaluate(
        (axes) => {
          (window as unknown as { pad: { axes: number[] } }).pad.axes = [...axes, 0, 0];
        },
        [x, y],
      ),
  };
};

test('the whole way from the loading screen into a flight with a gamepad', async ({ game, page }) => {
  const pad = await plugIn(page);
  await game.open({ profile: HALFWAY });
  await pad.tap('a');
  await expect(game.button(/^Continue/)).toBeFocused();

  await pad.tap('down');
  await expect(game.button(/^Flight of the day/)).toBeFocused();
  await pad.tap('up');
  await pad.tap('a');
  await expect(game.button('Launch')).toBeVisible();

  // From the chart down to the button that starts the flight.
  await pad.stick(0, 1);
  await expect(game.button('Launch')).toBeFocused();
  await pad.stick(0, 0);
  await pad.tap('a');
  await game.inFlight();
  await page.waitForFunction(() => window.sunward.session!.world.phase === 'fight');

  await pad.stick(-1, 0);
  await expect.poll(async () => (await game.ship()).x).toBeLessThan(-6);
  await pad.stick(0, 0);
  await pad.hold('rt', true);
  await expect.poll(async () => (await game.ship()).shots).toBeGreaterThan(5);
  await pad.hold('rt', false);

  await pad.tap('menu');
  await expect(game.heading('Paused')).toBeVisible();
  await pad.tap('b');
  await expect(game.heading('Paused')).toBeHidden();
});
