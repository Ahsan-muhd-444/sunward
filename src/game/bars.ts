import { needsHomeScreen } from './fullScreen';
import { Store } from './store';

/**
 * Safari on an iPhone lets no game fill the screen, and on its side the bars take a quarter of the picture. They only go
 * away when somebody scrolls the page. So the page is made taller than the screen, and the player swipes up once. After
 * that the page must stay where it is, because at its start the bars come back.
 */
export const bars = new Store<{ ask: null | 'swipe' | 'home' }>({ ask: null });

/** Pixels. A thin strip that stays is no reason to ask. */
const STRIP = 30;
/** Pixels of a swipe that was meant, and how long the bars take to go away after it, in milliseconds. */
const SWIPE = 24;
const SETTLE = 700;

/** Somebody would rather play with the bars, or the swipe does nothing in this browser. */
let given = false;
let wait: ReturnType<typeof setTimeout> | undefined;

const page = (): DOMTokenList => document.documentElement.classList;

const shown = (): boolean => innerWidth > innerHeight && Math.min(screen.width, screen.height) - innerHeight > STRIP;

const look = (): void => {
  if (given) return;
  if (!shown()) bars.set({ ask: null });
  else if (bars.get().ask === null) {
    page().add('tall');
    scrollTo(0, 0);
    bars.set({ ask: 'swipe' });
  }
};

/** The bars go away a moment after the swipe. When they are still there, the swipe is no help on this phone. */
const swiped = (): void => {
  clearTimeout(wait);
  if (bars.get().ask !== 'swipe' || scrollY < SWIPE) return;
  wait = setTimeout(() => {
    if (!given && shown()) bars.set({ ask: 'home' });
  }, SETTLE);
};

export const watchBars = (): void => {
  if (!needsHomeScreen() || self !== top) return;
  addEventListener('resize', look);
  addEventListener('scroll', swiped);
  look();
};

/** Only while the note is there a finger may move the page. In a flight it steers the ship. */
export const letSwipe = (on: boolean): void => void page().toggle('swipe', on);

export const keepBars = (): void => {
  given = true;
  bars.set({ ask: null });
};
