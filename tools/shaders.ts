/**
 * Lists every shader that is built after the loading screen. There should be none, because building one
 * stops the picture for a moment.
 *
 *   node tools/shaders.ts
 */
import { openBrowser } from './browser.ts';
import { allSectors } from './pilot.ts';

const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on(
  'console',
  (m) => (m.type() === 'warning' || m.type() === 'error') && console.log(m.type(), m.text().slice(0, 300)),
);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.addInitScript(() => {
  const built: string[] = [];
  Object.assign(window, { built });
  const P = WebGL2RenderingContext.prototype;
  const link = P.linkProgram;
  P.linkProgram = function (p) {
    const code = this.getShaderSource(this.getAttachedShaders(p)!.at(-1)!)!;
    built.push(
      `${/SHADER_NAME (\S+)/.exec(code)?.[1] ?? 'raw'} ${code.length} ${/#define KIND \d/.exec(code)?.[0] ?? ''}`,
    );
    link.call(this, p);
  };
});
await page.goto(process.env.URL ?? 'http://localhost:5173/');
await page.waitForFunction('window.sunward?.state.get().ready', null, { timeout: 60_000 });
const news = async (what: string): Promise<void> => {
  const list = (await page.evaluate('window.built.splice(0)')) as string[];
  console.log(what.padEnd(26), list.length, list.slice(0, 12).join(' | '));
};
await news('while loading');
await page.keyboard.press('Enter');
await page.waitForTimeout(1200);
await news('menu');
for (const screen of ['map', 'hangar', 'results']) {
  await page.evaluate(`window.sunward.go?.('${screen}')`);
  await page.waitForTimeout(500);
  await news(screen);
}
for (const sector of await allSectors(page)) {
  await page.evaluate(
    `sunward.state.set({ sector: '${sector}' }); sunward.launch({ mode: 'sector', sector: '${sector}', seed: 3 })`,
  );
  await page.waitForTimeout(2500);
  await news(sector);
  await page.evaluate(`(async () => {
    const { Bot } = await import('/src/sim/bot.ts');
    const { startBoss } = await import('/src/sim/boss.ts');
    const { SECTORS } = await import('/src/content/sectors/index.ts');
    const bot = new Bot(1);
    // Everything the ship can do, so that all of it is drawn.
    let n = 0;
    sunward.engine.input.poll = () => Object.assign(bot.think(sunward.session.world), { dash: ++n % 90 === 0, nova: n % 300 === 0, overdrive: n % 200 === 0 });
    const w = sunward.session.world;
    w.player.hull = 1e6;
    w.player.overdrive = 1;
    w.player.drones = 2;
    w.player.droneT = 99;
    w.player.missiles = 3;
    w.script.stop();
    startBoss(w, SECTORS['${sector}'].boss);
  })()`);
  await page.waitForTimeout(6000);
  await news(`${sector}, boss`);
}
await page.evaluate(`sunward.launch({ mode: 'endless', sector: 'rime', seed: 3 })`);
await page.waitForTimeout(2500);
await news('endless');
for (const sector of ['tempest', 'foundry', 'rime']) {
  await page.evaluate(`sunward.engine.view.jumpTo('${sector}')`);
  await page.waitForTimeout(2500);
  await news(`travel to ${sector}`);
}
await browser.close();
