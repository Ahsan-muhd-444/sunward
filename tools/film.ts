/**
 * Records a short moving picture out of real flights, with the display, for the README.
 *
 *   node tools/film.ts docs/images/flight.webp rime:3:2,tempest:boss:12,corona:boss:15
 *
 * Every scene is a sector, a wave (or `gates` or `boss`) and how many seconds of it to skip. The autopilot flies.
 * Set SECONDS for the length of a scene, RATE for pictures per second and QUALITY from 0 to 1.
 * The dev server must be running. The result is an animated WebP, which plays in every browser and on GitHub.
 */
import { writeFileSync } from 'node:fs';
import { openBrowser } from './browser.ts';
import { flyOn, flyTo, noAwards, openGame, veteran } from './pilot.ts';

const [, , file, list = 'rime:3:2', width = '960', height = '540'] = process.argv;
if (!file) throw new Error('Usage: node tools/film.ts <file.webp> <sector:wave:skip,...> [width] [height]');
const [w, h] = [Number(width), Number(height)];
const seconds = Number(process.env.SECONDS ?? 3);
const rate = Number(process.env.RATE ?? 15);
const quality = Number(process.env.QUALITY ?? 0.62);

const browser = await openBrowser();

/** Records one scene. Returns WebP pictures in even steps of time. */
const record = async (sector: string, wave: string, skip: number): Promise<string[]> => {
  const page = await openGame(browser, { width: w, height: h, scale: 2, store: { profile: veteran } });
  await noAwards(page);
  await flyTo(page, { sector, wave: wave === 'boss' || wave === 'gates' ? wave : Number(wave) });
  await flyOn(page, skip);

  const shots: { time: number; data: string }[] = [];
  const cdp = await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame', (f) => {
    shots.push({ time: (f.metadata.timestamp ?? 0) * 1000, data: f.data });
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: w, maxHeight: h, everyNthFrame: 1 });
  await page.waitForTimeout(seconds * 1000 + 300);
  await cdp.send('Page.stopScreencast');

  const start = shots[0]!.time;
  const off = (shot: { time: number }, t: number): number => Math.abs(shot.time - start - t);
  const chosen: string[] = [];
  for (let t = 0; t < seconds * 1000; t += 1000 / rate) {
    chosen.push(shots.reduce((best, shot) => (off(shot, t) < off(best, t) ? shot : best)).data);
  }

  const studio = await browser.newPage();
  const stills = await studio.evaluate(
    async ({ pictures, w, h, quality }) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const g = canvas.getContext('2d', { alpha: false })!;
      const out: string[] = [];
      for (const data of pictures) {
        const image = new Image();
        image.src = `data:image/jpeg;base64,${data}`;
        await image.decode();
        g.drawImage(image, 0, 0, w, h);
        out.push(canvas.toDataURL('image/webp', quality).split(',')[1]!);
      }
      return out;
    },
    { pictures: chosen, w, h, quality },
  );
  await page.close();
  await studio.close();
  return stills;
};

const stills: string[] = [];
for (const scene of list.split(',')) {
  const [sector = 'rime', wave = '3', skip = '2'] = scene.split(':');
  stills.push(...(await record(sector, wave, Number(skip))));
  console.log(`${scene}: done`);
}
await browser.close();

/** WebP files are lists of chunks: a name of four letters, the length and the data, filled up to an even length. */
const chunk = (name: string, data: Buffer): Buffer => {
  const head = Buffer.alloc(8);
  head.write(name, 0, 'latin1');
  head.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
};
const int24 = (n: number): Buffer => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
const size = Buffer.concat([int24(w - 1), int24(h - 1)]);

/** The part of a WebP file that holds the picture itself, without the colour profile around it. */
const pictureOf = (webp: Buffer): Buffer => {
  for (let at = 12; at < webp.length;) {
    const end = at + 8 + webp.readUInt32LE(at + 4);
    if (webp.toString('latin1', at, at + 4) === 'VP8 ') return chunk('VP8 ', webp.subarray(at + 8, end));
    at = end + (end % 2);
  }
  throw new Error('The browser did not make a normal WebP picture');
};

/** Milliseconds, and a note that the picture replaces the one before. */
const timing = Buffer.concat([int24(Math.round(1000 / rate)), Buffer.from([2])]);
const frames = stills.map((still) =>
  chunk('ANMF', Buffer.concat([int24(0), int24(0), size, timing, pictureOf(Buffer.from(still, 'base64'))])),
);
const body = Buffer.concat([
  Buffer.from('WEBP', 'latin1'),
  chunk('VP8X', Buffer.concat([Buffer.from([2, 0, 0, 0]), size])),
  chunk('ANIM', Buffer.alloc(6)),
  ...frames,
]);
const riff = Buffer.alloc(8);
riff.write('RIFF', 0, 'latin1');
riff.writeUInt32LE(body.length, 4);
writeFileSync(file, Buffer.concat([riff, body]));
console.log(`${file}: ${frames.length} pictures, ${((body.length + 8) / 1024 / 1024).toFixed(1)} MB`);
