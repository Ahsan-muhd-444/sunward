/**
 * Measures frame times on the real graphics card, in the busiest moments of the game.
 * node tools/perf.ts [quality,quality...] [width] [height] [frames] [name of one scene]
 * The numbers include the simulation, all drawing and waiting for the graphics card.
 */
import { openBrowser } from './browser.ts';

const [, , list = 'low,medium,high,ultra', width = '1920', height = '1080', count = '120', only = ''] = process.argv;
const SCENES = [
  { name: 'Rime, waves', play: { sector: 'rime', t: 40, level: 3 } },
  { name: 'Tempest, Leviathan', play: { sector: 'tempest', t: 10, after: 'bossStart', skipTo: 'leviathan', level: 3 } },
  { name: 'Foundry, Anvil', play: { sector: 'foundry', t: 12, after: 'bossStart', skipTo: 'anvil', level: 4 } },
  {
    name: 'Cinder, Twins',
    play: { sector: 'cinder', t: 14, after: 'bossStart', skipTo: 'twins', level: 3, drones: 2 },
  },
  {
    name: 'Corona, Eclipse',
    play: { sector: 'corona', t: 26, after: 'bossStart', skipTo: 'eclipse', level: 4, drones: 2 },
  },
  { name: 'Wake, Loom', play: { sector: 'wake', t: 14, after: 'bossStart', skipTo: 'loom', level: 4 } },
  { name: 'Beacon, Pharos', play: { sector: 'beacon', t: 14, after: 'bossStart', skipTo: 'pharos', level: 4 } },
  { name: 'Nest, Matriarch', play: { sector: 'nest', t: 16, after: 'bossStart', skipTo: 'matriarch', level: 4 } },
  { name: 'Glass, Echo', play: { sector: 'glass', t: 14, after: 'bossStart', skipTo: 'echo', level: 5 } },
  { name: 'Horizon, Nyx', play: { sector: 'horizon', t: 20, after: 'bossStart', skipTo: 'nyx', level: 5 } },
];

const browser = await openBrowser();
try {
  for (const quality of list.split(',')) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(`${process.env.LAB_URL ?? 'http://localhost:5173'}/lab.html?quality=${quality}`);
    await page.waitForFunction(() => 'lab' in window, null, { timeout: 45_000 });
    if (quality === list.split(',')[0]) console.log(await page.evaluate(() => window.lab.gpu));
    console.log(`\n${quality.toUpperCase()} at ${width}x${height}`);
    for (const scene of SCENES.filter((x) => x.name.toLowerCase().includes(only.toLowerCase()))) {
      const r = await page.evaluate(
        ([play, w, h, n]) => window.lab.bench(play as never, w as number, h as number, n as number),
        [scene.play, Number(width), Number(height), Number(count)] as const,
      );
      const ms = (n: number): string => `${n.toFixed(2)} ms`.padStart(9);
      console.log(
        `${scene.name.padEnd(20)} frame ${ms(r.frame)}  p95 ${ms(r.p95)}  worst ${ms(r.worst)}  script ${ms(r.script)}  ` +
          `${(1000 / r.frame).toFixed(0).padStart(4)} fps  ${r.calls} calls  ${(r.triangles / 1e6).toFixed(2)} M tris  ${r.shots.toFixed(0)} shots`,
      );
      if (r.spikes.length) console.log(`   ${r.spikes.slice(0, 8).join('\n   ')}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
