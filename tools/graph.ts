/**
 * Draws how long every picture of a flight was on the screen, for docs/04-testing.md.
 *
 *   SAVE=chip.json GPU=low WAVE=10 node tools/flight.ts corona 45
 *   SAVE=card.json WAVE=10 node tools/flight.ts corona 45
 *   node tools/graph.ts docs/images/smooth.svg "Built-in graphics=chip.json" "RTX 2050=card.json"
 *
 * There are more pictures than pixels, so every column goes from the shortest to the longest picture
 * of that moment. One slow picture among thousands is still a line that sticks out.
 */
import { readFileSync, writeFileSync } from 'node:fs';

export interface Saved {
  sector: string;
  size: string;
  refresh: number;
  /** Milliseconds each picture was on the screen. */
  gaps: number[];
  /** Seconds after the start when the boss was announced. */
  boss: number | null;
}

const [, , out, ...parts] = process.argv;
if (!out || parts.length === 0) throw new Error('node tools/graph.ts <file.svg> "<name>=<file.json>" ...');

const INK = '#0a1d22';
const LINE = '#1d4b56';
const BONE = '#f2e6ce';
const QUIET = '#a9bdb8';
const SUN = '#e67c2c';

const W = 960;
const LEFT = 76;
const RIGHT = 118;
const PLOT = 132;
const TOP = 78;
const STEP = PLOT + 74;
const MOST = 36;
const H = TOP + STEP * parts.length + 4;
const wide = W - LEFT - RIGHT;

const svg: string[] = [];
const text = (x: number, y: number, s: string, color: string, size = 13, more = ''): void => {
  svg.push(`<text x="${x}" y="${y}" fill="${color}" font-size="${size}"${more}>${s}</text>`);
};

const saved = parts.map((part) => {
  const [name = '', file = ''] = part.split('=');
  return { name, ...(JSON.parse(readFileSync(file, 'utf8')) as Saved) };
});
const NAMES: Record<string, string> = {
  rime: 'Rime Belt',
  wake: 'The Wake',
  nest: 'The Nest',
  glass: 'Glass Sea',
  horizon: 'Event Horizon',
};
const place = NAMES[saved[0]!.sector] ?? saved[0]!.sector.replace(/^./, (c) => c.toUpperCase());
text(24, 32, 'How long every picture stays on the screen', BONE, 17, ' font-weight="600"');
const seconds = Math.round(saved[0]!.gaps.reduce((a, b) => a + b, 0) / 1000);
text(24, 54, `${seconds} seconds in ${place}, flown by the autopilot`, QUIET);

saved.forEach(({ name, gaps, size, boss }, i) => {
  const top = TOP + i * STEP + 26;
  const y = (ms: number): number => top + PLOT - (Math.min(ms, MOST) / MOST) * PLOT;
  const total = gaps.reduce((a, b) => a + b, 0);
  const x = (ms: number): number => LEFT + (ms / total) * wide;

  text(LEFT, top - 12, name, BONE, 14, ' font-weight="600"');
  const rate = (1000 * gaps.length) / total;
  const longest = Math.max(...gaps);
  text(
    W - RIGHT,
    top - 12,
    `${gaps.length.toLocaleString('en')} pictures at ${size.replace('x', ' × ')}, ${rate.toFixed(1)} per second`,
    QUIET,
    13,
    ' text-anchor="end"',
  );

  for (const rate of [144, 60, 30]) {
    const ms = 1000 / rate;
    svg.push(`<path d="M${LEFT} ${y(ms).toFixed(1)}H${W - RIGHT}" stroke="${LINE}"/>`);
    text(LEFT - 10, y(ms) + 4, `${ms.toFixed(0)} ms`, QUIET, 12, ' text-anchor="end"');
    text(W - RIGHT + 10, y(ms) + 4, `${rate} per second`, QUIET, 12);
  }

  // The shortest and the longest picture of every column.
  const low = Array.from({ length: wide }, () => Infinity);
  const high = Array.from({ length: wide }, () => 0);
  let t = 0;
  let worst = 0;
  for (const gap of gaps) {
    const c = Math.min(wide - 1, Math.floor((t / total) * wide));
    low[c] = Math.min(low[c]!, gap);
    if (gap > high[c]!) high[c] = gap;
    if (gap === longest) worst = t;
    t += gap;
  }
  const d = high
    .map((ms, c) => (ms ? `M${LEFT + c + 0.5} ${(y(low[c]!) + 0.8).toFixed(1)}V${(y(ms) - 0.8).toFixed(1)}` : ''))
    .join('');
  svg.push(`<path d="${d}" stroke="${SUN}"/>`);

  // A slow picture gets its label next to the peak. If there is none, the label goes above the band.
  const peak = longest > 1.5 * (total / gaps.length);
  const end = worst > total * 0.8;
  text(
    x(worst) + (end ? -7 : 7),
    y(longest) + (peak ? 4 : -8),
    `longest ${longest.toFixed(0)} ms`,
    BONE,
    12,
    end ? ' text-anchor="end"' : '',
  );

  svg.push(`<path d="M${LEFT} ${top + PLOT}H${W - RIGHT}" stroke="${QUIET}"/>`);
  for (let s = 0; s * 1000 <= total; s += 10)
    text(x(s * 1000), top + PLOT + 18, `${s} s`, QUIET, 12, s ? ' text-anchor="middle"' : '');
  if (boss !== null) {
    const at = x(boss * 1000);
    svg.push(`<path d="M${at.toFixed(1)} ${top}V${top + PLOT}" stroke="${QUIET}" stroke-opacity=".6"/>`);
    text(at + 7, y(25) + 4, 'boss arrives', QUIET, 12);
  }
});

writeFileSync(
  out,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" fill="none" font-family="Segoe UI, Roboto, Helvetica, Arial, sans-serif">
<title>How long every picture stays on the screen</title>
<rect width="${W}" height="${H}" rx="8" fill="${INK}"/>
${svg.join('\n')}
</svg>
`,
);
console.log(`${out}: ${parts.length} flights`);
