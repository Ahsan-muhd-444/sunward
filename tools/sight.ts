/**
 * Can everything that hurts be seen at first glance? Puts all enemies and rocks into the real picture of a level,
 * frozen, and measures how much of each one stands out from the background behind it.
 *
 *   node tools/sight.ts [all or sector,...] [computer,phone] [folder for pictures]
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from 'playwright';
import type { App } from '../src/game/app';
import type { EnemyId, PlayerInput, RockSize } from '../src/sim/types';

interface Thing {
  name: string;
  x: number;
  z: number;
  enemy?: EnemyId;
  rock?: RockSize;
  elite?: boolean;
  rich?: boolean;
}

export interface Sight {
  name: string;
  /** Area that stands out clearly, compared with the area of the hit circle. */
  visible: number;
  /** How many times brighter than the background it is on average, the way web pages measure contrast. */
  contrast: number;
  /** Width of the hit circle in pixels of the page. */
  size: number;
}

const enemy = (name: EnemyId, x: number, z: number): Thing => ({ name, enemy: name, x, z });
const rock = (size: RockSize, x: number, z: number, rich = false): Thing => ({
  name: `${rich ? 'rich ' : ''}rock ${size}`,
  rock: size,
  rich,
  x,
  z,
});

/** Small ships stand far away, where they appear. Nothing covers anything else. */
export const PICTURES: Record<'enemies' | 'rocks', Thing[]> = {
  enemies: [
    enemy('mite', -18, -36),
    enemy('dart', -12, -36),
    enemy('hornet', -5, -36),
    enemy('weaver', 2.5, -36),
    enemy('sower', 10.5, -36),
    enemy('needle', 18.5, -36),
    enemy('bulwark', -17, -22),
    enemy('hound', -9, -22),
    enemy('lash', -2, -22),
    enemy('prism', 4.5, -22),
    enemy('hydra', 12, -22),
    enemy('mine', 18, -22),
    enemy('pod', -3, -8),
    enemy('brood', -11, -8),
    { ...enemy('hornet', 5, -9), name: 'elite hornet', elite: true },
    { ...enemy('bulwark', 12, -9), name: 'elite bulwark', elite: true },
  ],
  rocks: [
    rock(0, -17, -36),
    rock(1, -11, -36),
    rock(2, -2, -36),
    rock(3, 11, -36),
    rock(0, -16, -12),
    rock(1, -10, -12),
    rock(2, -2, -12),
    rock(1, 7, -12, true),
  ],
};

/** Starts a level, stops the clock at the first moment of the fight and shows nothing but the given things. */
export const show = (page: Page, things: Thing[]): Promise<void> =>
  page.evaluate(async (list) => {
    const app = (window as unknown as { sunward: App }).sunward;
    const w = app.session!.world;
    const pools = [w.enemies, w.rocks, w.hostile, w.friendly, w.pickups, w.beams];
    const idle: PlayerInput = {
      moveX: 0,
      moveZ: 0,
      target: null,
      fire: false,
      dash: false,
      nova: false,
      overdrive: false,
      pick: 0,
    };
    document.hasFocus = () => true;
    delete (w as { step?: unknown }).step;
    while (w.phase === 'intro') w.step(idle);
    w.script.stopAll();
    for (const pool of pools) pool.clear();
    w.drainEvents();
    for (const t of list) {
      if (t.enemy)
        w.spawnEnemy(t.enemy, t.x, t.z, { hx: t.x, hz: t.z, heading: Math.PI, pheading: Math.PI, elite: t.elite });
      else w.spawnRock(t.rock!, t.x, t.z, 0, 0, t.rich);
    }
    Object.assign(w.player, { x: 0, px: 0, z: 5, pz: 5, vx: 0, vz: 0 });
    w.step = () => {};
    await new Promise((done) => setTimeout(done, 700));
  }, things);

/** Takes two pictures, with the things and without them, and compares them. */
export const sights = (page: Page, things: Thing[]): Promise<Sight[]> =>
  page.evaluate(async (list) => {
    const app = (window as unknown as { sunward: App }).sunward;
    const w = app.session!.world;
    const { camera, renderer } = app.engine!.stage;
    const canvas = renderer.domElement;
    const scale = canvas.width / canvas.clientWidth;
    // The game asked for the next picture first, so it is drawn when this runs.
    const picture = (): Promise<Uint8ClampedArray> =>
      new Promise((done) =>
        requestAnimationFrame(() => {
          const copy = document.createElement('canvas');
          copy.width = canvas.width;
          copy.height = canvas.height;
          const ctx = copy.getContext('2d', { willReadFrequently: true })!;
          ctx.drawImage(canvas, 0, 0);
          done(ctx.getImageData(0, 0, copy.width, copy.height).data);
        }),
      );
    const linear = Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4));
    const light = (p: Uint8ClampedArray, i: number): number =>
      0.2126 * linear[p[i]!]! + 0.7152 * linear[p[i + 1]!]! + 0.0722 * linear[p[i + 2]!]!;
    const place = camera.position.clone();
    const radii = [...w.enemies.items.slice(0, w.enemies.count), ...w.rocks.items.slice(0, w.rocks.count)];
    const spots = list.map((t) => {
      const r = radii.find((o) => o.x === t.x && o.z === t.z)!.r;
      place.set(t.x, 0, t.z).project(camera);
      const [cx, cy] = [((place.x + 1) / 2) * canvas.width, ((1 - place.y) / 2) * canvas.height];
      place.set(t.x + r, 0, t.z).project(camera);
      return { name: t.name, cx, cy, r: ((place.x + 1) / 2) * canvas.width - cx };
    });
    const full = await picture();
    for (const pool of [w.enemies, w.rocks]) pool.clear();
    await picture();
    const empty = await picture();
    return spots.map(({ name, cx, cy, r }) => {
      const around: number[] = [];
      const reach = r * 1.5;
      for (let y = Math.max(0, Math.ceil(cy - reach)); y <= Math.min(canvas.height - 1, cy + reach); y++)
        for (let x = Math.max(0, Math.ceil(cx - reach)); x <= Math.min(canvas.width - 1, cx + reach); x++)
          if (Math.hypot(x - cx, y - cy) <= reach) around.push((y * canvas.width + x) * 4);
      const ground = around.reduce((sum, i) => sum + light(empty, i), 0) / around.length;
      let clear = 0;
      let sum = 0;
      let own = 0;
      for (const i of around) {
        const l = light(full, i);
        const k = (l + 0.05) / (ground + 0.05);
        if (Math.max(k, 1 / k) >= 3) clear++;
        const change = [0, 1, 2].reduce((most, c) => Math.max(most, Math.abs(full[i + c]! - empty[i + c]!)), 0);
        if (change < 14) continue;
        own++;
        sum += l;
      }
      return {
        name,
        visible: clear / (Math.PI * r * r),
        contrast: (sum / Math.max(1, own) + 0.05) / (ground + 0.05),
        size: (2 * r) / scale,
      };
    });
  }, things);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { openBrowser } = await import('./browser.ts');
  const { allSectors, openGame, seasoned } = await import('./pilot.ts');
  const [, , only = 'all', screens = 'computer,phone', folder] = process.argv;
  const SIZES: Record<string, { width: number; height: number; scale: number }> = {
    computer: { width: 1600, height: 900, scale: 1 },
    phone: { width: 844, height: 390, scale: 2 },
  };
  if (folder) mkdirSync(folder, { recursive: true });
  const browser = await openBrowser();
  const sectors = only === 'all' ? await allSectors(await openGame(browser, SIZES.computer!)) : only.split(',');
  const jobs = screens.split(',').flatMap((screen) => sectors.map((sector) => ({ screen, sector })));
  const table = new Map<string, Map<string, string>>();
  const work = async (): Promise<void> => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { screen, sector } = job;
      const page = await openGame(browser, {
        ...SIZES[screen]!,
        store: { profile: seasoned, settings: { quality: 'high' } },
      });
      await page.evaluate(`window.sunward.launch({ mode: 'sector', sector: '${sector}', seed: 7 })`);
      await page.waitForTimeout(1500);
      for (const [what, things] of Object.entries(PICTURES)) {
        await show(page, things);
        if (folder) {
          await page.addStyleTag({ content: '#ui, [data-layer] { visibility: hidden !important }' });
          await page.screenshot({ path: join(folder, `${sector}-${screen}-${what}.png`) });
        }
        for (const [i, s] of (await sights(page, things)).entries()) {
          const row = `${s.name.padEnd(14)} ${things[i]!.z}`;
          if (!table.has(row)) table.set(row, new Map());
          table.get(row)!.set(`${sector} ${screen}`, `${s.visible.toFixed(2)} ${s.contrast.toFixed(1)}`.padEnd(10));
        }
      }
      await page.close();
    }
  };
  try {
    await Promise.all([work(), work(), work()]);
  } finally {
    await browser.close();
  }
  const columns = screens.split(',').flatMap((screen) => sectors.map((s) => `${s} ${screen}`));
  console.log(' '.repeat(20) + columns.map((c) => c.replace(/(\w{4})\w* (\w)\w*/, '$1 $2').padEnd(10)).join(' '));
  for (const [row, cells] of table)
    console.log(row.padEnd(19), columns.map((c) => cells.get(c) ?? '-'.padEnd(10)).join(' '));
}
