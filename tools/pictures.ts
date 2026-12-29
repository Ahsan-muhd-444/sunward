/**
 * Takes the pictures for the README out of the running game and saves them in docs/images.
 * The one called "preview" goes to public: chats show it when somebody sends the link of the game.
 *
 *   node tools/pictures.ts                 all of them
 *   node tools/pictures.ts chart hangar    only these
 *
 * The dev server must be running. OUT=folder saves them somewhere else, to compare them first.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Page } from 'playwright';
import { openBrowser } from './browser.ts';
import { flyOn, flyTo, letGo, noAwards, openGame, veteran, type Goal } from './pilot.ts';

const only = process.argv.slice(2);
const out = process.env.OUT ?? 'docs/images';
mkdirSync(out, { recursive: true });

interface Job {
  name: string;
  go: (page: Page) => Promise<unknown>;
  /** Where it goes and how large it is. Otherwise a WebP picture of 1280 by 720 for the README. */
  file?: string;
  size?: [width: number, height: number];
}

const flight = (name: string, goal: Goal, seconds: number): Job => ({
  name,
  go: async (page) => {
    await flyTo(page, goal);
    await flyOn(page, seconds);
  },
});

const screen = (name: string, code: string): Job => ({
  name,
  go: async (page) => {
    await page.evaluate(code);
    await page.waitForTimeout(3000);
  },
});

/** The title when the ship flies close by on the right, with something to shoot at. In slow motion the colours fade, so not then. */
const title = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    `(() => {
      const { demo, engine } = window.sunward;
      const { player, enemies } = demo.world;
      const eye = engine.stage.camera;
      const ship = eye.position.clone().set(player.x, 0, player.z);
      const far = eye.position.distanceTo(ship);
      const { x, y } = ship.project(eye);
      return player.overdriveT <= 0 && enemies.count >= 3 && far > 15 && far < 19 && x > 0.32 && x < 0.6 && y > -0.52 && y < -0.32;
    })()`,
    null,
    { polling: 'raf', timeout: 120_000 },
  );
};

const JOBS: readonly Job[] = [
  { name: 'title', go: title },
  screen('chart', 'window.sunward.openMap()'),
  screen('hangar', 'window.sunward.openHangar()'),
  {
    name: 'gates',
    go: async (page) => {
      await flyTo(page, { sector: 'wake', wave: 'gates' });
      await letGo(page);
      await flyOn(page, 2.2);
    },
  },
  screen('letter', "window.sunward.openLetter('cinder')"),
  {
    // The first level explains the dash to somebody who has never flown.
    name: 'lesson',
    go: async (page) => {
      await page.evaluate("window.sunward.launch({ sector: 'rime', seed: 3, school: true })");
      await page.waitForFunction("window.sunward.session?.world.phase === 'fight'", null, { timeout: 60_000 });
      await page.evaluate(`(() => {
        const s = window.sunward.session;
        const w = s.world;
        const still = { moveX: 0, moveZ: 0, target: null, fire: false, dash: false, nova: false, overdrive: false, pick: 0 };
        for (let i = 0; i < 40000 && w.lesson?.id !== 'dash'; i++) {
          const gift = w.pickups.items[0];
          const rock = w.rocks.items[0];
          const goal = w.pickups.count ? gift : rock;
          w.step({ ...still, fire: true, target: goal ? { x: goal.x, z: Math.max(goal.z, w.pickups.count ? -30 : 4) } : null });
        }
      })()`);
      await page.waitForTimeout(1500);
    },
  },
  flight('ice', { sector: 'rime', wave: 4 }, 5),
  flight('leviathan', { sector: 'tempest', wave: 'boss' }, 14),
  flight('anvil', { sector: 'foundry', wave: 'boss' }, 13),
  flight('twins', { sector: 'cinder', wave: 'boss' }, 10.5),
  flight('eclipse', { sector: 'corona', wave: 'boss' }, 16),
  flight('loom', { sector: 'wake', wave: 'boss' }, 12),
  flight('pharos', { sector: 'beacon', wave: 'boss' }, 12),
  flight('matriarch', { sector: 'nest', wave: 'boss' }, 12),
  flight('echo', { sector: 'glass', wave: 'boss' }, 12),
  flight('nyx', { sector: 'horizon', wave: 'boss' }, 19),
  {
    name: 'preview',
    go: async (page) => {
      // Only the name of the game and the flight behind it.
      await page.addStyleTag({
        content: 'main > * { scale: 1.4; transform-origin: 0 0 } main > * + * { display: none !important }',
      });
      await title(page);
    },
    file: 'public/preview.jpg',
    size: [1200, 630],
  },
];

const browser = await openBrowser();
for (const job of JOBS) {
  if (only.length > 0 && !only.includes(job.name)) continue;
  const [width, height] = job.size ?? [1280, 720];
  const page = await openGame(browser, {
    width: Math.round(width * 1.25),
    height: Math.round(height * 1.25),
    store: { profile: veteran, settings: { quality: 'ultra' } },
  });
  await noAwards(page);
  await job.go(page);
  const png = await page.screenshot();
  const studio = await browser.newPage();
  const file = job.file ?? `${out}/${job.name}.webp`;
  const small = await studio.evaluate(
    async ([data, w, h, type]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const g = canvas.getContext('2d', { alpha: false })!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(image, 0, 0, w, h);
      return canvas.toDataURL(type, 0.86).split(',')[1]!;
    },
    [png.toString('base64'), width, height, file.endsWith('.jpg') ? 'image/jpeg' : 'image/webp'] as const,
  );
  await page.close();
  await studio.close();
  writeFileSync(file, Buffer.from(small, 'base64'));
  console.log(`${file}: ${Math.round(readFileSync(file).length / 1024)} KB`);
}
await browser.close();
