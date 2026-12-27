/**
 * Visits the game like a new player and like one who comes back: how long is the loading screen up,
 * and does any screen make the picture stop when it opens for the first time?
 *
 *   npm run build && npm run preview
 *   node tools/visits.ts [visits]          GPU=low uses the slower graphics chip of a laptop
 *
 * A browser prepares its own drawing code when something new appears, and keeps it for the next visit.
 * The rehearsal behind the loading screen makes sure that this happens before the first flight.
 */
import type { Page } from 'playwright';
import { openBrowser } from './browser.ts';

const VISITS = Number(process.argv[2] ?? 2);
const URL = process.env.URL ?? 'http://localhost:4173/';
/** Milliseconds. A screen with 144 pictures per second shows each one for 7. */
const PIPELINE = 8;
const TASK = 24;
const GAP = 24;

interface TraceEvent {
  name: string;
  ph: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  args: Record<string, unknown>;
}

type Step = [name: string, ms: number, run: string | ((page: Page) => Promise<void>)];

const hover =
  (...points: [number, number][]) =>
  async (page: Page): Promise<void> => {
    for (const [x, y] of points) {
      await page.mouse.move(x, y, { steps: 6 });
      await page.waitForTimeout(300);
    }
  };

const STEPS: readonly Step[] = [
  ['title', 1800, 'sunward.enter()'],
  // Two, because every card stands on slightly different fractions of a pixel while it moves.
  ['awards', 10_500, 'sunward.state.set({ awards: ["rime", "tempest"] })'],
  ['mouse', 200, hover([700, 700], [180, 545])],
  ['settings', 700, 'sunward.openOverlay("settings")'],
  ['help', 700, 'sunward.back(); sunward.openOverlay("help")'],
  ['records', 900, 'sunward.back(); sunward.openRecords()'],
  ['chart', 1300, 'sunward.openMap()'],
  ['buttons', 200, hover([1650, 1000], [120, 60])],
  ['hangar', 1900, 'sunward.openHangar()'],
  ['ships', 200, hover([760, 980], [900, 980], [1040, 980])],
  ['flight', 2500, 'sunward.launch({ mode: "sector", sector: "rime", seed: 3 })'],
  ['pause', 800, 'sunward.pause()'],
  ['photo', 800, 'sunward.openPhoto()'],
  ['lost', 2500, 'sunward.back(); sunward.back(); sunward.onEnd(false)'],
  ['flight', 1500, 'sunward.launch({ mode: "sector", sector: "rime", seed: 3 })'],
  ['won', 3000, 'sunward.onEnd(true)'],
  ['film', 14_000, 'sunward.openEnding()'],
];

const browser = await openBrowser();
/** Keeps its files and saves between the visits, like the browser of somebody who comes back. */
const player = await browser.newContext({ viewport: { width: 1920, height: 1080 } });

const visit = async (n: number): Promise<void> => {
  const page = await player.newPage();
  await page.goto(URL);
  await page.waitForFunction('window.sunward?.state.get().ready', null, { timeout: 60_000, polling: 20 });
  console.log(
    `\nVisit ${n}: ready after ${(((await page.evaluate('performance.now()')) as number) / 1000).toFixed(1)} s`,
  );
  await page.waitForTimeout(600);

  const events: TraceEvent[] = [];
  const cdp = await player.newCDPSession(page);
  cdp.on('Tracing.dataCollected', (d) => events.push(...(d.value as unknown as TraceEvent[])));
  const includedCategories = [
    'devtools.timeline',
    'disabled-by-default-devtools.timeline',
    'blink.user_timing',
    'viz',
    'gpu',
    'skia.shaders',
    'disabled-by-default-skia.shaders',
    'disabled-by-default-skia.gpu',
  ];
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories } });
  await page.waitForTimeout(300);
  // The page is asked for a new picture as soon as the last one is on the screen.
  await page.evaluate(`{
    let last = performance.now();
    const next = (now) => {
      if (now - last > ${GAP}) performance.mark('gap ' + (now - last).toFixed(0));
      last = now;
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }`);
  for (const [name, ms, run] of STEPS) {
    await page.evaluate(`performance.mark('step ${name}')`);
    if (typeof run === 'string') await page.evaluate(`{ ${run} }`);
    else await run(page);
    await page.waitForTimeout(ms);
  }
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.end');
  await done;
  await page.close();

  const threads = new Map<string, string>();
  for (const e of events) if (e.name === 'thread_name') threads.set(`${e.pid}/${e.tid}`, String(e.args.name));
  const marks = events.filter((e) => e.name.startsWith('step ')).sort((a, b) => a.ts - b.ts);
  let clean = true;
  marks.forEach((m, i) => {
    const end = marks[i + 1]?.ts ?? Infinity;
    const long = (thread: string, name: RegExp, min: number): string =>
      events
        .filter(
          (e) =>
            e.ph === 'X' &&
            e.ts >= m.ts &&
            e.ts < end &&
            (e.dur ?? 0) > min * 1000 &&
            name.test(e.name) &&
            threads.get(`${e.pid}/${e.tid}`) === thread,
        )
        .map((e) => `${((e.dur ?? 0) / 1000).toFixed(0)} ms (after ${((e.ts - m.ts) / 1000).toFixed(0)})`)
        .join(', ');
    const drawing = long('CrGpuMain', /FinishPaintRenderPass|DoEndRasterCHROMIUM$/, PIPELINE);
    const script = long('CrRendererMain', /^RunTask$/, TASK);
    const gaps = events
      .filter((e) => e.name.startsWith('gap ') && e.ts >= m.ts && e.ts < end)
      .map((e) => `${e.name.slice(4)} ms (after ${((e.ts - m.ts) / 1000).toFixed(0)})`)
      .join(', ');
    if (!drawing && !script && !gaps) return;
    clean = false;
    const names = events
      .filter((e) => e.name === 'createGraphicsPipeline' && e.ts >= m.ts - 20_000 && e.ts < end)
      .map((e) => String(e.args.desc));
    console.log(
      `  ${m.name.slice(5).padEnd(10)}${gaps && ` picture stops: ${gaps}`}${drawing && `  browser prepares: ${drawing}`}${script && `  page is busy: ${script}`}`,
    );
    if (drawing) for (const name of new Set(names)) console.log(`             ${name}`);
  });
  if (clean) console.log('  Nothing stops the picture, on none of the screens.');
};

for (let n = 1; n <= VISITS; n++) await visit(n);
await browser.close();
