import { Store } from './store';

/**
 * On a phone that lies on its side, the bar of the browser takes up to a quarter of the picture. So there the game fills
 * the whole screen. Browsers only allow that right after a tap.
 */
const isOn = (): boolean => document.fullscreenElement != null;

export const fullScreen = new Store({ on: isOn(), allowed: document.fullscreenEnabled === true });
document.addEventListener('fullscreenchange', () => fullScreen.set({ on: isOn() }));

/** Somebody has pressed the button to leave. After that it never comes back by itself. */
let left = false;

/** The shorter side of the largest phones is far below this, and the one of the smallest tablets above it. */
const PHONE = 600;
const isPhone = (): boolean => Math.min(screen.width, screen.height) < PHONE;

const open = async (): Promise<void> => {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Not every browser can turn the picture. Then the note about turning the phone is still there.
    if (isPhone()) await (screen.orientation as unknown as { lock(to: string): Promise<void> }).lock('landscape');
  } catch {
    // The game works in a window as well.
  }
};

/** Called by the taps that start something: the first one, the start of a flight, and the end of a break. */
export const fillScreen = (): void => {
  if (left || isOn() || !fullScreen.get().allowed || !matchMedia('(hover: none) and (pointer: coarse)').matches) return;
  if (navigator.userActivation?.isActive === false) return;
  void open();
};

/** The button in the corner of the title. */
export const toggleFullScreen = (): void => {
  left = isOn();
  if (left) void document.exitFullscreen().catch(() => undefined);
  else void open();
};

/** An iPhone only lets videos fill the screen. A game has to be started from the home screen for that. */
export const needsHomeScreen = (): boolean =>
  /iPhone|iPod/.test(navigator.userAgent) &&
  !fullScreen.get().allowed &&
  !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
