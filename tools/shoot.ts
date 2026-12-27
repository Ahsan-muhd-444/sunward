/**
 * Takes contact sheets from the lab page.
 * node tools/shoot.ts out.png '{"cols":2,"w":960,"h":540,"cells":[{"model":"kestrel"}]}'
 */
import { writeFileSync } from 'node:fs';
import { openBrowser } from './browser.ts';

const [, , out, json, quality = 'high'] = process.argv;
if (!out || !json) throw new Error('Usage: node tools/shoot.ts <file.png> <json> [quality]');
const job = JSON.parse(json) as { cols: number; w: number; h: number; cells: unknown[] };

const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems: string[] = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text().slice(0, 1500)}`);
});
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
try {
  await page.goto(`${process.env.LAB_URL ?? 'http://localhost:5173'}/lab.html?quality=${quality}`);
  await page.waitForFunction(() => 'lab' in window, null, { timeout: 45_000 });
  const started = Date.now();
  const url = await page.evaluate((j) => window.lab.sheet(j.cells as never, j.cols, j.w, j.h), job);
  writeFileSync(out, Buffer.from(url.split(',')[1]!, 'base64'));
  console.log(`${out} in ${Date.now() - started} ms on ${await page.evaluate(() => window.lab.gpu)}`);
} catch (e) {
  console.log(`FAILED: ${(e as Error).message}`);
} finally {
  if (problems.length) console.log([...new Set(problems)].slice(0, 8).join('\n'));
  await browser.close();
}
