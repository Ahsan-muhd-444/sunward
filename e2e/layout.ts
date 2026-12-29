import { expect, type Page } from '@playwright/test';

/** Is called on every screen. */
export type Look = (name: string) => Promise<void>;

/** A window in pixels, and the space that a phone needs at both sides and at the bottom. */
export type Shape = readonly [width: number, height: number, sides?: number, bottom?: number];

/** Space at the edges of the window that a phone needs for its camera and its round corners, in pixels. */
export interface Edges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const NOTHING: Edges = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Looks at every text and every button on the screen, the way a careful person would. Returns a sentence for
 * everything that is cut off, lies under something else or runs into another text.
 */
export const mistakes = (page: Page, edges: Edges = NOTHING): Promise<string[]> =>
  page.evaluate((safe) => {
    interface Box {
      left: number;
      top: number;
      right: number;
      bottom: number;
    }
    interface Item {
      el: Element;
      name: string;
      box: Box;
      /** The part that is left after all scrolling parents have cut it. */
      seen: Box;
      /** The list it is in, if that is longer than its window. */
      list: Element | null;
      /** It stays in its place while the list goes on behind it. */
      pinned: boolean;
      /** It is flying in or out. */
      moves: boolean;
    }
    const root = document.querySelector('#root')!;
    const window_: Box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const free: Box = {
      left: safe.left,
      top: safe.top,
      right: innerWidth - safe.right,
      bottom: innerHeight - safe.bottom,
    };
    const common = (a: Box, b: Box): Box => ({
      left: Math.max(a.left, b.left),
      top: Math.max(a.top, b.top),
      right: Math.min(a.right, b.right),
      bottom: Math.min(a.bottom, b.bottom),
    });
    const wide = (b: Box): number => b.right - b.left;
    const high = (b: Box): number => b.bottom - b.top;
    const empty = (b: Box): boolean => wide(b) < 1 || high(b) < 1;
    const inside = (b: Box, o: Box, slack = 1): boolean =>
      b.left > o.left - slack && b.top > o.top - slack && b.right < o.right + slack && b.bottom < o.bottom + slack;
    const short = (text: string | null): string => (text ?? '').trim().replace(/\s+/g, ' ').slice(0, 44);
    const shown = (el: Element): boolean =>
      !el.closest('[inert]') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });

    const flying = (el: Element): boolean => {
      for (let p: Element | null = el; p && p !== root; p = p.parentElement)
        if (
          p.getAnimations().some((a) => a.playState === 'running' && a.effect!.getComputedTiming().endTime !== Infinity)
        )
          return true;
      return false;
    };

    const isPinned = (el: Element, list: Element | null): boolean => {
      for (let p: Element | null = el; list && p && p !== list; p = p.parentElement)
        if (getComputedStyle(p).position === 'sticky') return true;
      return false;
    };

    const item = (el: Element, name: string, box: Box): Item => {
      let seen = box;
      let list: Element | null = null;
      for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(p);
        if (overflowX === 'visible' && overflowY === 'visible') continue;
        seen = common(seen, p.getBoundingClientRect());
        if (/auto|scroll/.test(overflowY) && p.scrollHeight > p.clientHeight + 1) list ??= p;
      }
      return { el, name, box, seen, list, pinned: isPinned(el, list), moves: flying(el) };
    };

    const texts: Item[] = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode as Text;
      const el = node.parentElement!;
      if (!node.data.trim() || !shown(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (!empty(r)) texts.push(item(el, short(node.data), r));
    }
    const buttons = [...root.querySelectorAll<HTMLElement>('button, input')]
      .filter(shown)
      .map((el) => item(el, short(el.getAttribute('aria-label') ?? el.textContent), el.getBoundingClientRect()))
      .filter((b) => !empty(b.box));

    const found = new Set<string>();
    // What a screen reader says. Hidden words do not count, and a picture alone says nothing.
    for (const { el } of buttons) {
      const { labels, innerText, title } = el as HTMLInputElement;
      const label = el.getAttribute('aria-label') ?? el.getAttribute('aria-labelledby') ?? labels?.[0]?.innerText;
      if (!(label || innerText || title).trim()) found.add(`A button has no name: ${el.outerHTML.slice(0, 90)}`);
    }

    for (const { el, name, box, list, pinned, moves } of [...texts, ...buttons]) {
      if (moves) continue;
      if (empty(common(box, window_))) {
        // Texts may wait outside for their turn. A button that nobody can reach is of no use.
        if (!list && buttons.some((b) => b.el === el)) found.add(`"${name}" is outside the window`);
        continue;
      }
      // A list may go on below the edge, but not at the sides.
      const scrolls = list && !pinned;
      if (scrolls ? box.left > free.left - 1 && box.right < free.right + 1 : inside(box, free)) continue;
      found.add(`"${name}" is cut off or in the corner of a phone`);
    }

    for (const { el, name, box, seen, list, pinned } of buttons) {
      if (empty(seen) || (el as HTMLButtonElement).disabled) continue;
      for (const [x, y] of [
        [0.5, 0.5],
        [0.2, 0.2],
        [0.8, 0.2],
        [0.2, 0.8],
        [0.8, 0.8],
      ] as const) {
        const [across, down] = [box.left + wide(box) * x, box.top + high(box) * y];
        // The list ends before this point. A round button that is cut has nothing in the corners of what is left.
        if (across < seen.left || across > seen.right || down < seen.top || down > seen.bottom) continue;
        const top = document.elementFromPoint(across, down);
        if (!top || el.contains(top) || !root.contains(top)) continue;
        if (!(list?.contains(top) && !pinned && isPinned(top, list)))
          found.add(
            `"${name}" lies under "${short(top.getAttribute('aria-label') ?? top.textContent) || top.tagName}"`,
          );
      }
    }

    // Letters do not fill the whole height of their line.
    const ink = ({ seen }: Item): Box => ({
      left: seen.left + 1,
      right: seen.right - 1,
      top: seen.top + high(seen) * 0.24,
      bottom: seen.bottom - high(seen) * 0.24,
    });
    const solid = texts.filter((t) => !empty(t.seen));
    solid.forEach((a, i) => {
      for (const b of solid.slice(i + 1)) {
        if (a.el === b.el || (a.list && a.list === b.list && a.pinned !== b.pinned)) continue;
        const both = common(ink(a), ink(b));
        if (wide(both) > 1.5 && high(both) > 1.5) found.add(`"${a.name}" runs into "${b.name}"`);
      }
      for (const b of buttons) {
        if (b.el.contains(a.el) || empty(b.seen) || (a.list && a.list === b.list && a.pinned !== b.pinned)) continue;
        const both = common(ink(a), b.seen);
        if (wide(both) > 1.5 && high(both) > 1.5) found.add(`"${a.name}" stands on the button "${b.name}"`);
      }
    });

    // The lower corners have round gauges, 280 units wide. Things stand inside or outside, but never on the lines.
    const signs = [...root.querySelectorAll('[class*="_hud_"] :is(svg, kbd)')]
      .filter((el) => shown(el) && !el.closest('button'))
      .map((el) =>
        item(el, `${short(el.textContent)} in ${el.closest('div, p, li')!.className}`, el.getBoundingClientRect()),
      );
    for (const [corner, inner, outer] of [
      ['vitals', 227, 258],
      ['weapons', 231, 258],
    ] as const) {
      const gauge = root.querySelector(`[class*="_${corner}_"]`);
      if (!gauge || !shown(gauge)) continue;
      const frame = gauge.getBoundingClientRect();
      const x = corner === 'vitals' ? frame.left : frame.right;
      const y = frame.bottom;
      const unit = wide(frame) / 280;
      const report = (name: string, near: number, far: number): void => {
        if (near / unit < outer - 1 && far / unit > inner + 1) found.add(`"${name}" stands on the gauge`);
      };
      for (const t of solid) {
        if (!t.el.closest('[class*="_hud_"]')) continue;
        const b = ink(t);
        report(
          t.name,
          Math.hypot(Math.max(b.left - x, x - b.right, 0), Math.max(b.top - y, y - b.bottom, 0)),
          Math.hypot(Math.max(x - b.left, b.right - x), Math.max(y - b.top, b.bottom - y)),
        );
      }
      // Buttons are round, and so are most of the signs.
      for (const { el, name, box } of [...signs, ...buttons]) {
        if (!el.closest('[class*="_hud_"]')) continue;
        const middle = Math.hypot((box.left + box.right) / 2 - x, (box.top + box.bottom) / 2 - y);
        report(name, middle - high(box) / 2, middle + high(box) / 2);
      }
    }

    // The free space for the ship in the hangar. On a wide screen it is as high as the window, and the name is in it.
    const table = root.querySelector('[class*="_turntable_"]')?.getBoundingClientRect();
    if (table && table.height < innerHeight - 1)
      for (const { name, moves, area } of [
        ...solid.map((t) => ({ ...t, area: ink(t) })),
        ...buttons.map((b) => ({ ...b, area: b.seen })),
      ]) {
        const both = common(area, table);
        if (!moves && wide(both) > 1.5 && high(both) > 1.5) found.add(`"${name}" stands in front of the ship`);
      }

    // In flight no word may stand on the ship, unless it has turned see-through.
    const { session, engine } = window.sunward;
    if (session?.world.phase === 'fight' && session.world.player.alive) {
      const { x, z } = session.world.player;
      const { camera } = engine!.stage;
      const [left, right, top, bottom] = (
        [
          [-1.6, 0],
          [1.6, 0],
          [0, -1.8],
          [0, 1.2],
        ] as const
      ).map(([aside, back]) =>
        camera.position
          .clone()
          .set(x + aside, 0, z + back)
          .project(camera),
      );
      const hull: Box = {
        left: ((left!.x + 1) / 2) * innerWidth,
        right: ((right!.x + 1) / 2) * innerWidth,
        top: ((1 - top!.y) / 2) * innerHeight,
        bottom: ((1 - bottom!.y) / 2) * innerHeight,
      };
      for (const t of solid) {
        const both = common(ink(t), hull);
        if (t.el.closest('[class*="_hud_"]') && !t.el.closest('[data-back]') && wide(both) > 1.5 && high(both) > 1.5)
          found.add(`"${t.name}" stands on the ship`);
      }
    }
    return [...found];
  }, edges);

/** Where the ship waits when nobody steers, there has to be room for it. Names every part that makes way for it there. */
const faded = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const world = window.sunward.session?.world;
    if (world?.phase !== 'fight' || Math.hypot(world.player.x, world.player.z - 1) > 0.5) return [];
    return [...document.querySelectorAll('[data-back="ship"]')].map((el) => el.textContent.trim().slice(0, 30));
  });

/**
 * Looks at every list that is longer than its window. An arrow has to say so, without covering anything, and every button
 * has to be free once it is brought into view, which is what the arrow keys do.
 */
const longLists = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found: string[] = [];
    const named = (el: Element): string =>
      `"${(el.getAttribute('aria-label') ?? el.textContent).trim().replace(/\s+/g, ' ').slice(0, 44)}"`;
    const touch = (a: DOMRect, b: DOMRect): boolean =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5;

    for (const list of document.querySelectorAll<HTMLElement>('#root *')) {
      const { overflowY, paddingBottom } = getComputedStyle(list);
      if (!/auto|scroll/.test(overflowY)) continue;
      const before = list.scrollTop;
      list.scrollTop = 1e6;
      // How far one can scroll to see more. The empty space at the end does not count.
      const below = list.scrollTop - before - parseFloat(paddingBottom);
      list.scrollTop = before;
      const arrow = list.querySelector('[class*="_more_"]') ?? list.parentElement!.querySelector('[class*="_more_"]');
      const promised = arrow?.checkVisibility({ opacityProperty: true }) ?? false;
      if (below > 6 && !promised) found.push(`The list ${named(list)} goes on, and nothing says so`);
      if (below < 2 && promised) found.push(`The list ${named(list)} is at its end and still has an arrow`);
      if (below < 2) continue;

      const buttons = [...list.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')].filter(
        (b) => b.checkVisibility() && !b.disabled,
      );
      const inside = arrow && list.contains(arrow) ? arrow.getBoundingClientRect() : null;
      // The box of a heading is as wide as its column, so only its words count. The arrow itself cannot be pressed, so
      // what the page finds there lies below it. That may be a description that hides the rest of the list anyway.
      const words = document.createRange();
      for (const el of inside ? list.querySelectorAll('button, h3') : []) {
        words.selectNodeContents(el);
        const box = (el.matches('h3') ? words : el).getBoundingClientRect();
        if (!touch(box, inside!)) continue;
        const under = document.elementFromPoint(
          (Math.max(box.left, inside!.left) + Math.min(box.right, inside!.right)) / 2,
          (Math.max(box.top, inside!.top) + Math.min(box.bottom, inside!.bottom)) / 2,
        );
        if (under && el.contains(under)) found.push(`The arrow covers ${named(el)}`);
      }

      for (const el of buttons) {
        el.scrollIntoView({ block: 'nearest' });
        const box = el.getBoundingClientRect();
        const free = [0.5, 0.15, 0.85].every((y) =>
          [0.5, 0.15, 0.85].every((x) => {
            const top = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y);
            return top !== null && el.contains(top);
          }),
        );
        // Below the list the page gets dark, and there the arrow stands.
        const goesOn = list.scrollHeight - list.scrollTop - list.clientHeight > 40;
        const dark = !inside && goesOn && box.bottom > arrow!.getBoundingClientRect().top + 1;
        if (!free || dark) found.push(`${named(el)} stays covered`);
      }
      list.scrollTop = before;
    }
    return found;
  });

const settled = (page: Page): Promise<unknown> =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== 'running' || a.effect!.getComputedTiming().endTime === Infinity),
  );

/** Gives the screen one shape after the other and reads it every time. SHOTS=folder also saves a picture of each. */
export const inEveryShape = async (page: Page, shapes: readonly Shape[]): Promise<Look> => {
  const cdp = await page.context().newCDPSession(page);
  return async (name) => {
    for (const [width, height, sides = 0, bottom = 0] of shapes) {
      await page.setViewportSize({ width, height });
      const insets = { left: sides, leftMax: sides, right: sides, rightMax: sides, bottom, bottomMax: bottom };
      await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets } as never);
      await page.waitForTimeout(60);
      await settled(page);
      // While the window changes, a part can lie on the ship for a moment. It takes up to a second to come back.
      await expect
        .configure({ soft: true })
        .poll(() => faded(page), { message: `see-through, ${name} in ${width} x ${height}`, timeout: 2500 })
        .toEqual([]);
      // A name card looks for its new place in the next picture, and a busy computer takes a moment to draw that.
      await expect
        .configure({ soft: true })
        .poll(() => mistakes(page, { top: 0, right: sides, bottom, left: sides }), {
          message: `${name} in ${width} x ${height}`,
          timeout: 2500,
        })
        .toEqual([]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${width}x${height} ${name}.png` });
      expect.soft(await longLists(page), `lists, ${name} in ${width} x ${height}`).toEqual([]);
    }
  };
};
