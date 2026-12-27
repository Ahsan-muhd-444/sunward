import type { Page } from '@playwright/test';
import { SECTOR_ORDER } from '../src/content/sectors';
import { MOON } from '../src/sim/powers';
import type { Card } from '../src/sim/types';
import { PICTURES, show, sights } from '../tools/sight';
import { expect, HALFWAY, test } from './game';

/**
 * Players said that they could not tell the ships and rocks from the background. So here the finished game shows
 * all of them in every level, and each one has to stand out from what is behind it.
 */
for (const sector of SECTOR_ORDER)
  test(`everything that hurts jumps out in ${sector}`, async ({ game, page }) => {
    await game.start({ profile: HALFWAY });
    await page.evaluate((id) => window.sunward.launch({ mode: 'sector', sector: id, seed: 7 }), sector);
    await game.inFlight();
    for (const things of Object.values(PICTURES)) {
      await show(page, things);
      const all = await sights(page, things);
      expect(all).toHaveLength(things.length);
      // Half of the hit circle has to be clearly brighter than the background, a thin line around it is not enough.
      // The brood is a ring with gaps, five times as wide as the small ships. A little less of it is still a lot.
      const least = (name: string): number => (name.includes('brood') ? 0.4 : 0.5);
      expect(all.filter((s) => s.visible < least(s.name) || s.contrast < 3)).toEqual([]);
    }
  });

/** The brightness of a colour, 0 to 1, the way web pages measure contrast. */
const light = ([r, g, b]: readonly number[]): number => {
  const [x, y, z] = [r!, g!, b!].map((c) => (c / 255 <= 0.04 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
};

/**
 * Lets the moons of the plane fly once around it, and returns all words that are hard to read at some point.
 * `parts` finds the elements whose words are measured, `inside` is the selector of the box around them.
 */
const lostInMoons = async (page: Page, inside: string, parts: string): Promise<string[]> => {
  const words = await page.evaluate(
    (selector) =>
      [...document.querySelectorAll<HTMLElement>(selector)]
        .map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const { x, y, width: w, height: h } = range.getBoundingClientRect();
          const { color, fontSize } = getComputedStyle(el);
          const ink = color.match(/[\d.]+/g)!.map(Number);
          return { text: el.textContent, x, y, w, h, ink, big: parseFloat(fontSize) >= 24 };
        })
        .filter(({ w, h }) => w > 0 && h > 0),
    `${inside} ${parts}`,
  );
  expect(words.length).toBeGreaterThan(0);
  // Only the letters go. A dark plate behind them is a part of what is measured.
  await page.addStyleTag({ content: `${inside} * { color: transparent !important; text-shadow: none !important }` });

  const worst = new Map<string, number>();
  for (let step = 0; step < 12; step++) {
    await page.evaluate((k) => {
      const { session, hangar } = window.sunward;
      const p = (session ?? hangar!).world.player;
      p.pmoonA = p.moonA = (k / 12) * ((Math.PI * 2) / 3);
    }, step);
    await page.waitForTimeout(120);
    const picture = (await page.screenshot()).toString('base64');
    const behind = await page.evaluate(
      async ([data, list]) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
        const g = canvas.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(image, 0, 0);
        // A phone has several real pixels for every pixel of the page.
        const fine = image.width / innerWidth;
        return list.map(({ x, y, w, h }) => {
          const { data: p } = g.getImageData(x * fine, y * fine, w * fine, h * fine);
          const all: number[][] = [];
          for (let i = 0; i < p.length; i += 4) all.push([p[i]!, p[i + 1]!, p[i + 2]!]);
          all.sort((a, b) => a[0]! + a[1]! + a[2]! - b[0]! - b[1]! - b[2]!);
          return all[Math.floor(all.length * 0.98)]!;
        });
      },
      [picture, words] as const,
    );
    words.forEach(({ text, ink, big }, i) => {
      const contrast = (light(ink) + 0.05) / (light(behind[i]!) + 0.05) / (big ? 3 : 4.5);
      worst.set(text!, Math.min(worst.get(text!) ?? Infinity, contrast));
    });
  }
  return [...worst].filter(([, contrast]) => contrast < 1).map(([text, c]) => `${text}: ${c.toFixed(2)}`);
};

const MOONS: Card = { kind: 'power', id: 'moons', ranks: 1 };

for (const [where, width, height] of [
  ['on a wide screen', 1600, 900],
  ['on a tablet', 1180, 820],
  ['on an upright tablet', 820, 1180],
  ['on a phone', 844, 390],
] as const) {
  test(`the words about a ship can be read while a moon flies past behind them ${where}`, async ({ game, page }) => {
    await page.setViewportSize({ width, height });
    await game.start({ profile: { ...HALFWAY, road: { rime: [MOONS, MOONS, MOONS] } } });
    await page.evaluate(() => window.sunward.openHangar());
    await page.waitForFunction(() => !window.sunward.state.get().covered);
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      window.sunward.hangar!.frame = () => [];
    });
    expect(await lostInMoons(page, '[class*="_ship_"]', ':is(h2, p, dt)')).toEqual([]);
  });

  test(`the hint at the gates can be read while a moon flies past behind it ${where}`, async ({ game, page }) => {
    await page.setViewportSize({ width, height });
    await game.start({ profile: { ...HALFWAY, road: { rime: [MOONS, MOONS, MOONS] } } });
    await page.evaluate(() => window.sunward.launch({ sector: 'foundry', seed: 7 }));
    await game.inFlight();
    await game.toGates([
      { kind: 'power', id: 'heavy', ranks: 1 },
      { kind: 'power', id: 'nanites', ranks: 1 },
      { kind: 'power', id: 'storm', ranks: 1 },
    ]);
    // The ship waits exactly so far above the hint that its moons fly past behind the words.
    await page.evaluate((distance) => {
      const { session, engine } = window.sunward;
      session!.paused = true;
      const { camera, height: h } = engine!.stage;
      const hint = document.querySelector('[class*="_hint_"]')!.getBoundingClientRect();
      const point = camera.position.clone();
      let [far, near] = [-20, 20];
      for (let i = 0; i < 30; i++) {
        const z = (far + near) / 2;
        const y = ((1 - point.set(0, 0, z).project(camera).y) / 2) * h;
        if (y < hint.y + hint.height / 2) far = z;
        else near = z;
      }
      const p = session!.world.player;
      p.x = p.px = 0;
      p.z = p.pz = far - distance;
    }, MOON.distance);
    await page.waitForTimeout(1000);
    await expect(page.locator('[class*="_hint_"]'), 'the ship itself is not behind it').not.toHaveAttribute(
      'data-back',
    );
    expect(await lostInMoons(page, '[class*="_hint_"]', 'span')).toEqual([]);
  });
}
