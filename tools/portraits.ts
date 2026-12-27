/**
 * Renders the pictures for the menus out of the game's own models and skies.
 *
 *   node tools/portraits.ts          everything
 *   node tools/portraits.ts sun      only files whose name starts with "sun"
 *
 * The dev server must be running. The files go to src/assets and are part of the build.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openBrowser } from './browser.ts';

const only = process.argv[2] ?? '';
const out = 'src/assets';

interface Job {
  file: string;
  w: number;
  h: number;
  quality?: number;
  cell: object;
}

const jobs: Job[] = [
  // Views through the telescope
  { file: 'sectors/rime', w: 400, h: 400, cell: { look: 'rime', skyPitch: -9, yaw: 22.5, pitch: 13, fov: 40 } },
  { file: 'sectors/tempest', w: 400, h: 400, cell: { look: 'tempest', skyPitch: -9, yaw: 3, pitch: 7, fov: 42 } },
  { file: 'sectors/foundry', w: 400, h: 400, cell: { look: 'foundry', skyPitch: -9, yaw: 25, pitch: 11.5, fov: 40 } },
  { file: 'sectors/cinder', w: 400, h: 400, cell: { look: 'cinder', skyPitch: -9, yaw: -7, pitch: 8, fov: 44 } },
  { file: 'sectors/corona', w: 400, h: 400, cell: { look: 'corona', skyPitch: -9, yaw: 0, pitch: 0, fov: 40 } },
  { file: 'sectors/wake', w: 400, h: 400, cell: { look: 'wake', skyPitch: -9, yaw: -12, pitch: 0, fov: 34, time: 14 } },
  { file: 'sectors/beacon', w: 400, h: 400, cell: { look: 'beacon', skyPitch: -9, yaw: -12, pitch: 3, fov: 28 } },
  { file: 'sectors/nest', w: 400, h: 400, cell: { look: 'nest', skyPitch: -9, yaw: -14, pitch: 5, fov: 36 } },
  { file: 'sectors/glass', w: 400, h: 400, cell: { look: 'glass', skyPitch: -9, yaw: -10, pitch: -3, fov: 38 } },
  { file: 'sectors/horizon', w: 400, h: 400, cell: { look: 'horizon', skyPitch: -9, yaw: -10, pitch: 0.5, fov: 31 } },
  // The sun with less and less of the shell around it
  ...[
    { closed: 0.94, broken: 0 },
    { closed: 0.74, broken: 0.05 },
    { closed: 0.52, broken: 0.12 },
    { closed: 0.3, broken: 0.25 },
    { closed: 0.12, broken: 0.45 },
    { closed: 0, broken: 0.86 },
  ].map((sun, i): Job => ({
    file: `sun/${i}`,
    w: 760,
    h: 760,
    quality: 0.8,
    cell: { look: 'corona', skyPitch: 0, yaw: 0, pitch: -11.2, fov: 60, sun },
  })),
  // The black hole while it is hungry, and when it gives its light back
  ...[0, 1].map((free): Job => ({
    file: `hole/${free}`,
    w: 760,
    h: 760,
    quality: 0.85,
    cell: { look: 'horizon', skyPitch: 0, yaw: -9, pitch: -9, fov: 42, alone: true, round: true, free },
  })),
  // Bosses
  {
    file: 'bosses/harrow',
    w: 760,
    h: 428,
    cell: { boss: 'harrow', dark: true, look: 'rime', yaw: 26, pitch: 24, dist: 31, fov: 34 },
  },
  {
    file: 'bosses/leviathan',
    w: 760,
    h: 428,
    cell: { boss: 'leviathan', dark: true, look: 'tempest', yaw: 62, pitch: 24, dist: 30, fov: 34 },
  },
  {
    file: 'bosses/anvil',
    w: 760,
    h: 428,
    cell: { boss: 'anvil', dark: true, look: 'foundry', yaw: 24, pitch: 28, dist: 32, fov: 34 },
  },
  {
    file: 'bosses/twins',
    w: 760,
    h: 428,
    cell: { boss: 'twins', dark: true, look: 'cinder', yaw: -14, pitch: 24, dist: 38, fov: 34 },
  },
  {
    file: 'bosses/eclipse',
    w: 760,
    h: 428,
    cell: { boss: 'eclipse', dark: true, look: 'corona', yaw: 24, pitch: 24, dist: 30, fov: 34 },
  },
  {
    file: 'bosses/loom',
    w: 760,
    h: 428,
    cell: { boss: 'loom', dark: true, look: 'wake', yaw: 24, pitch: 16, dist: 60, fov: 34 },
  },
  {
    file: 'bosses/pharos',
    w: 760,
    h: 428,
    cell: { boss: 'pharos', dark: true, look: 'beacon', yaw: 20, pitch: 18, dist: 44, fov: 34, open: 1, after: 2.8 },
  },
  {
    file: 'bosses/matriarch',
    w: 760,
    h: 428,
    cell: { boss: 'matriarch', dark: true, look: 'nest', yaw: -22, pitch: 18, dist: 44, fov: 34 },
  },
  {
    file: 'bosses/echo',
    w: 760,
    h: 428,
    cell: { boss: 'echo', dark: true, look: 'glass', yaw: 30, pitch: 24, dist: 24, fov: 34 },
  },
  {
    file: 'bosses/nyx',
    w: 760,
    h: 428,
    cell: { boss: 'nyx', dark: true, look: 'horizon', yaw: -18, pitch: 24, dist: 76, fov: 34, open: 0.75, rage: 0.4 },
  },
  // Enemies
  ...(
    [
      ['mite', 5.2],
      ['dart', 6],
      ['hornet', 8.4],
      ['weaver', 8],
      ['sower', 10],
      ['needle', 9],
      ['bulwark', 12],
      ['brood', 19],
      ['hound', 9.4],
      ['lash', 9],
      ['prism', 11],
      ['hydra', 14],
      ['pod', 9.6],
    ] as const
  ).map(([model, dist]): Job => ({
    file: `enemies/${model}`,
    w: 240,
    h: 180,
    cell: { model, dark: true, look: 'rime', yaw: 32, pitch: 30, dist, fov: 32 },
  })),
  // The player's ships
  ...(['kestrel', 'mistral', 'bastion'] as const).map((model): Job => ({
    file: `ships/${model}`,
    w: 360,
    h: 220,
    cell: {
      model,
      dark: true,
      look: 'rime',
      yaw: 148,
      pitch: 26,
      dist: model === 'bastion' ? 8.6 : 7.4,
      fov: 32,
      fx: [0.8, 0, 0, 0],
    },
  })),
];

const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
page.on('pageerror', (e) => console.log('page error:', e.message));
page.on('console', (m) => m.type() === 'warning' && console.log(m.text()));
try {
  await page.goto(`${process.env.LAB_URL ?? 'http://localhost:5173'}/lab.html?quality=high`);
  await page.waitForFunction(() => 'lab' in window, null, { timeout: 45_000 });
  let total = 0;
  for (const j of jobs.filter((x) => x.file.startsWith(only))) {
    const url = await page.evaluate((x) => window.lab.picture(x.cell as never, x.w, x.h, x.quality ?? 0.86), j);
    const data = Buffer.from(url.split(',')[1]!, 'base64');
    const file = join(out, `${j.file}.webp`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
    total += data.length;
    console.log(`${file}  ${(data.length / 1024).toFixed(0)} KB`);
  }
  console.log(`${(total / 1024).toFixed(0)} KB in total`);
} finally {
  await browser.close();
}
