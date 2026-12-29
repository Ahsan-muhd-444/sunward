import { app } from '@/game/app';

const CONTROLS = 'button:not(:disabled), input:not(:disabled)';

const frontLayer = (): HTMLElement => {
  const layers = [...document.querySelectorAll<HTMLElement>('[data-layer]')].filter(
    (l) => l.getClientRects().length > 0,
  );
  return layers[layers.length - 1] ?? document.body;
};

const visible = (el: HTMLElement): boolean => el.offsetParent !== null && !el.closest('[inert]');

/** Distance between two ranges, zero when they overlap. */
const gap = (a0: number, a1: number, b0: number, b1: number): number => Math.max(0, b0 - a1, a0 - b1);

export const focusFirst = (): void => {
  const layer = frontLayer();
  if (layer.contains(document.activeElement) && document.activeElement !== layer) return;
  const target = layer.querySelector<HTMLElement>('[data-first]') ?? layer.querySelector<HTMLElement>(CONTROLS);
  target?.focus({ preventScroll: true });
};

/** Without a control in that direction, the keys move the list of the window. That is how one reads the records. */
const scroll = (layer: HTMLElement, dy: number): void => {
  const list = layer.querySelector<HTMLElement>('[data-list]');
  list?.scrollBy({ top: dy * list.clientHeight * 0.4, behavior: 'smooth' });
};

/**
 * Moves the focus with arrow keys or a gamepad to the nearest control in a direction.
 * Only the front window counts, which is the last element with `data-layer`.
 */
export const moveFocus = (dx: number, dy: number): void => {
  const layer = frontLayer();
  const from = document.activeElement;
  if (!(from instanceof HTMLElement) || !layer.contains(from) || from === layer) {
    focusFirst();
    return;
  }
  const a = from.getBoundingClientRect();
  let best: HTMLElement | null = null;
  let bestCost = Infinity;
  for (const el of layer.querySelectorAll<HTMLElement>(CONTROLS)) {
    if (el === from || !visible(el)) continue;
    const b = el.getBoundingClientRect();
    const ahead =
      dx !== 0 ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom;
    const size = dx !== 0 ? Math.min(a.width, b.width) : Math.min(a.height, b.height);
    if (ahead < -size * 0.5) continue;
    const aside = dx !== 0 ? gap(a.top, a.bottom, b.top, b.bottom) : gap(a.left, a.right, b.left, b.right);
    const centre =
      dx !== 0 ? Math.abs(a.top + a.bottom - b.top - b.bottom) / 2 : Math.abs(a.left + a.right - b.left - b.right) / 2;
    const cost = Math.max(0, ahead) + aside * 3 + centre * 0.25;
    if (cost < bestCost) {
      bestCost = cost;
      best = el;
    }
  }
  if (!best) {
    scroll(layer, dy);
    return;
  }
  best.focus({ preventScroll: true });
  best.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
};

/** Sliders move with left and right instead of giving the focus away. */
const slide = (dx: number): boolean => {
  const el = document.activeElement;
  if (!(el instanceof HTMLInputElement) || el.type !== 'range' || dx === 0) return false;
  if (dx > 0) el.stepUp(Number(el.dataset.jump ?? 1));
  else el.stepDown(Number(el.dataset.jump ?? 1));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
};

const DIRECTIONS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Connects arrow keys, Escape and the gamepad to the menus. Returns a function that disconnects them. */
export const connectNavigation = (): (() => void) => {
  const onKey = (e: KeyboardEvent): void => {
    if (app.engine?.input.flying || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = DIRECTIONS[e.key];
    if (dir) {
      e.preventDefault();
      if (!slide(dir[0])) moveFocus(...dir);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (!e.repeat) app.back();
    } else if (e.repeat && (e.key === ' ' || e.key === 'Enter')) {
      // Whoever still holds the fire key when a flight ends does not want to press the button that comes up.
      e.preventDefault();
    }
  };
  addEventListener('keydown', onKey);
  const input = app.engine?.input;
  if (input) {
    input.menu = {
      move: (dx, dy) => {
        if (!slide(dx)) moveFocus(dx, dy);
      },
      accept: () => {
        const el = document.activeElement;
        if (el instanceof HTMLElement && el !== document.body) el.click();
        else focusFirst();
      },
      back: () => app.back(),
    };
  }
  return () => {
    removeEventListener('keydown', onKey);
    if (input) input.menu = null;
  };
};
