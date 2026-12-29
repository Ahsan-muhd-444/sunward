import type { Keys } from '../src/game/settings';
import { AT_THE_HOLE, HALFWAY, type Saved, test } from './game';
import { inEveryShape, type Shape } from './layout';
import { afterwards, encounters, farOut, letters, films, FLIGHTS, flights, menus } from './tour';

/** Windows that people really have. */
const WINDOWS: readonly Shape[] = [
  [1920, 1080],
  [2560, 1080],
  // Laptops, with the bars of the browser.
  [1440, 789],
  [1366, 633],
  [1280, 585],
  // Tablets, lying and standing.
  [1180, 820],
  [1024, 768],
  [820, 1180],
  // Half of a screen, small windows, and a screen on its side.
  [960, 1040],
  [768, 730],
  [683, 633],
  [960, 540],
  [800, 600],
  [600, 800],
  [1080, 1920],
];

/** Screens for fingers. Phones are held sideways. Their camera and round corners need space, and so does the line below. */
const TOUCH: readonly Shape[] = [
  [932, 430, 59, 21],
  [844, 390, 47, 21],
  // With the bar of the browser.
  [812, 325, 50, 21],
  // An old one without round corners.
  [667, 331],
  // Tablets again, because here they show the buttons for the thumbs and other hints.
  [1180, 820],
  [1024, 768],
  [820, 1180],
];

/** The largest display is the hardest to fit, and so are keys with long names. */
const FULL: Saved = {
  profile: { upgrades: { hull: 3, shield: 3, damage: 3, nova: 5 } },
  settings: {
    hudScale: 1.3,
    showFps: true,
    keys: { nova: ['NumpadMultiply', ''], overdrive: ['NumpadSubtract', ''] } as Keys,
  },
};

test.describe('nothing is cut off, covered or on top of something else, whatever shape the screen has', () => {
  test.slow();

  test('in the menus', async ({ game, page, isMobile }) => {
    await game.start({ profile: { ...HALFWAY, ...FLIGHTS } });
    await menus(game, await inEveryShape(page, isMobile ? TOUCH : WINDOWS));
  });

  test('in the menus of somebody who has come far', async ({ game, page, isMobile }) => {
    await game.start({ profile: AT_THE_HOLE });
    await farOut(game, await inEveryShape(page, isMobile ? TOUCH : WINDOWS));
  });

  test('in flight', async ({ game, page, isMobile }) => {
    await game.start(FULL);
    await flights(game, await inEveryShape(page, isMobile ? TOUCH : WINDOWS));
  });

  test('at the gates and the boss', async ({ game, page, isMobile }) => {
    await game.start(FULL);
    await encounters(game, await inEveryShape(page, isMobile ? TOUCH : WINDOWS));
  });

  test('the letters', async ({ game, page, isMobile }) => {
    await game.start({ profile: AT_THE_HOLE });
    await letters(game, await inEveryShape(page, isMobile ? TOUCH : WINDOWS));
  });

  test('after a flight', async ({ game, page, isMobile }) => {
    await game.start({ profile: { upgrades: { hull: 3, shield: 3, damage: 3 } } });
    await afterwards(game, await inEveryShape(page, isMobile ? TOUCH : WINDOWS));
  });

  test('in the two films', async ({ game, page, isMobile }) => {
    await game.start({ profile: AT_THE_HOLE });
    await films(game, await inEveryShape(page, isMobile ? TOUCH : WINDOWS));
  });
});
