/**
 * Opens the game in a real browser, follows a list of steps and saves screenshots.
 *
 *   node tools/look.ts <folder> '<steps as json>' [width] [height]
 *
 * Steps: {"js": "code"}, {"wait": ms}, {"until": "expression"}, {"shot": "name"}, {"key": "KeyW", "hold": ms},
 * {"click": "selector or text=..."}, {"mouse": [x, y]}, {"log": "expression"}
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser } from './browser.ts';

interface Step {
  js?: string;
  wait?: number;
  until?: string;
  shot?: string;
  key?: string;
  hold?: number;
  click?: string;
  mouse?: [number, number];
  log?: string;
}

const [, , folder = 'shots', json = '[]', width = '1920', height = '1080'] = process.argv;
mkdirSync(folder, { recursive: true });
const browser = await openBrowser();
const started = Date.now();
const clock = (): string => `${((Date.now() - started) / 1000).toFixed(1)}s`.padStart(6);
try {
  const touch = process.env.TOUCH === '1';
  const context = await browser.newContext({
    viewport: { width: Number(width), height: Number(height) },
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  // The same message often comes in every frame. Once is enough.
  const seen = new Set<string>();
  page.on('console', (m) => {
    const text = m.text().slice(0, 400);
    if ((m.type() !== 'error' && m.type() !== 'warning') || seen.has(text)) return;
    seen.add(text);
    console.log(clock(), m.type(), text);
  });
  page.on('pageerror', (e) =>
    console.log(clock(), 'PAGE ERROR', e.message, e.stack?.split('\n').slice(0, 4).join('\n')),
  );
  if (process.env.STORE) {
    await context.addInitScript((data) => {
      for (const [name, v] of Object.entries(JSON.parse(data) as Record<string, unknown>)) {
        const k = name === 'profile' ? 'profile-3' : name;
        if (localStorage.getItem(`sunward:${k}`) === null) localStorage.setItem(`sunward:${k}`, JSON.stringify(v));
      }
    }, process.env.STORE);
  }
  await page.goto(process.env.URL ?? 'http://localhost:5173/');
  await page.waitForFunction(() => 'sunward' in window, null, { timeout: 30_000 });
  await page.evaluate('window.app = window.sunward');
  for (const s of JSON.parse(json) as Step[]) {
    if (s.js !== undefined) await page.evaluate(s.js);
    if (s.click !== undefined) await page.click(s.click, { timeout: 5000 });
    if (s.mouse) await page.mouse.move(...s.mouse);
    if (s.key !== undefined) await page.keyboard.press(s.key, { delay: s.hold ?? 30 });
    if (s.until !== undefined) await page.waitForFunction(s.until, null, { timeout: 45_000, polling: 50 });
    if (s.wait !== undefined) await page.waitForTimeout(s.wait);
    if (s.log !== undefined) console.log(clock(), JSON.stringify(await page.evaluate(s.log)));
    if (s.shot !== undefined) {
      await page.screenshot({ path: join(folder, `${s.shot}.png`) });
      console.log(clock(), 'saved', s.shot);
    }
  }
} finally {
  await browser.close();
}
