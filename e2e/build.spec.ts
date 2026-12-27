import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';
import { expect, HALFWAY, NEARLY_DONE, test } from './game';

test('no shader is built after the loading screen, so nothing can stutter', async ({ game, page }) => {
  await game.start({ profile: NEARLY_DONE });
  expect((await game.newShaders()).length).toBeGreaterThan(20);
  await game.button(/^Continue/).click();
  await game.button('Hangar').click();
  await page.waitForFunction(
    () => window.sunward.state.get().screen === 'hangar' && !window.sunward.state.get().covered,
  );
  expect(await game.newShaders(), 'in the menus').toEqual([]);
  // The first one, and those with the most things that no other sector has. tools/shaders.ts looks at all ten.
  for (const sector of ['rime', 'glass', 'horizon'] as const) {
    await page.evaluate((id) => window.sunward.launch({ sector: id, seed: 11, difficulty: 'cadet' }), sector);
    await page.waitForFunction((id) => window.sunward.session?.sector === id, sector);
    await game.inFlight();
    await game.hurry(true);
    await page.waitForFunction(() => window.sunward.state.get().screen !== 'run', null, { timeout: 60_000 });
    await page.waitForTimeout(800);
    expect(await game.newShaders(), sector).toEqual([]);
  }
});

/** Draws the scene, or only what is far away, and returns a small copy: red, green and blue of 96 x 54 points. */
const picture = (page: Page, onlyFar = false): Promise<number[]> =>
  page.evaluate((far) => {
    const { engine } = window.sunward;
    engine!.stage.scene.visible = !far;
    engine!.drawNow();
    engine!.stage.scene.visible = true;
    const small = document.createElement('canvas');
    small.width = 96;
    small.height = 54;
    const c = small.getContext('2d')!;
    c.drawImage(engine!.canvas, 0, 0, 96, 54);
    return [...c.getImageData(0, 0, 96, 54).data].filter((_, i) => i % 4 < 3);
  }, onlyFar);

test('the picture is really drawn', async ({ game, page }) => {
  await game.start({ profile: NEARLY_DONE });
  await page.evaluate(() => window.sunward.launch({ sector: 'foundry', seed: 3 }));
  await game.inFlight();
  await page.waitForTimeout(1500);
  // How many different colours are there, and how bright is it?
  const points = await picture(page);
  const colours = new Set<number>();
  for (let i = 0; i < points.length; i += 3)
    colours.add(((points[i]! >> 3) << 10) | ((points[i + 1]! >> 3) << 5) | (points[i + 2]! >> 3));
  const light = points.reduce((sum, v) => sum + v, 0) / points.length;
  expect(colours.size).toBeGreaterThan(120);
  expect(light).toBeGreaterThan(8);
  expect(light).toBeLessThan(200);
});

test('the flight waits when the graphics card is reset, and the whole picture comes back', async ({ game, page }) => {
  await game.start({ profile: HALFWAY });
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
  await game.inFlight();
  await page.waitForTimeout(1200);
  await page.keyboard.press('Escape');
  await expect(game.heading('Paused')).toBeVisible();
  const before = await picture(page, true);
  await game.button('Resume').click();
  await page.waitForFunction(() => !window.sunward.session!.paused);

  // This is what happens after a driver update, or when a laptop wakes up.
  await page.evaluate(() => {
    const card = window.sunward.engine!.stage.renderer.getContext().getExtension('WEBGL_lose_context')!;
    card.loseContext();
    setTimeout(() => card.restoreContext(), 1500);
  });
  const note = page.getByRole('alert');
  await expect(note).toContainText('Your flight is paused');
  const { time } = await game.ship();
  // Nothing behind the note may react.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(note).toBeHidden({ timeout: 90_000 });
  expect((await game.ship()).time).toBe(time);
  await expect(game.heading('Paused')).toBeVisible();

  // Some pictures are painted only once and then kept in the memory of the card. They must be back:
  // the sky with its planets, and the film of the explosions.
  const after = await picture(page, true);
  expect(before.reduce((sum, v) => sum + v, 0) / before.length).toBeGreaterThan(8);
  // Two pictures of the same moment already differ by 1 to 3, because of the film grain. Without the sky it is 18.
  expect(after.reduce((sum, v, i) => sum + Math.abs(v - before[i]!), 0) / after.length).toBeLessThan(6);
  const fire = await page.evaluate(() => {
    const { stage, view } = window.sunward.engine!;
    const film = view.fx['film']['target'];
    const points = new Uint8Array(film.width * 4);
    stage.renderer.readRenderTargetPixels(film, 0, film.height / 16, film.width, 1, points);
    return Math.max(...points);
  });
  expect(fire).toBeGreaterThan(50);

  await game.newShaders();
  await expect(game.button('Resume')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await game.ship()).time).toBeGreaterThan(time);
  expect(await game.newShaders(), 'everything was prepared again').toEqual([]);
  // three.js tidies up things that went away with the old memory. The browser notes that, and nothing else.
  expect(game.problems.splice(0).filter((p) => !/delete\w*: object does not belong to this context/.test(p))).toEqual(
    [],
  );
});

test('if the picture stays away, the game offers to load the page again', async ({ game, page }) => {
  await game.start();
  await page.evaluate(() =>
    window.sunward.engine!.stage.renderer.getContext().getExtension('WEBGL_lose_context')!.loseContext(),
  );
  await expect(page.getByRole('alert')).toContainText('The picture comes back in a few seconds');
  await expect(game.button('Reload the page')).toBeFocused({ timeout: 20_000 });
  await page.keyboard.press('Enter');
  await game.loaded();
});

test('without 3D graphics the game says what to do', async ({ game, page }) => {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string) {
      if (kind !== 'webgl2') return getContext.call(this, kind);
      const statusMessage = sessionStorage.getItem('reason') ?? '';
      this.dispatchEvent(new WebGLContextEvent('webglcontextcreationerror', { statusMessage }));
      return null;
    } as typeof getContext;
  });
  await page.goto('/');
  await expect(page.getByText('Turn on hardware acceleration in its settings')).toBeVisible();
  // Chrome does this for two minutes after the second reset in a short time.
  await page.evaluate(() => sessionStorage.setItem('reason', 'Web page caused context loss and was blocked'));
  await page.reload();
  await expect(page.getByText('switched off 3D graphics for two minutes')).toBeVisible();
  expect(game.problems.splice(0).filter((p) => !/WebGL 2 is not available|was blocked/.test(p))).toEqual([]);
});

test('the single file works with a double click, with music from the audio thread', async ({ game, page }) => {
  const file = resolve(fileURLToPath(new URL('..', import.meta.url)), 'play/index.html');
  await game.start({}, pathToFileURL(file).href);
  await expect.poll(() => page.evaluate(() => window.sunward.engine!.sound.player.level())).toBeGreaterThan(0.005);
  await game.button(/^Start/).click();
  await game.button('Launch').click();
  await game.inFlight();
});

test('it runs inside a frame of another page that forbids almost everything', async ({ game, page }) => {
  const file = resolve(fileURLToPath(new URL('..', import.meta.url)), 'play/index.html');
  const rules =
    "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; font-src data:; img-src data: blob:";
  await page.route('https://game.test/', (route) =>
    route.fulfill({ path: file, contentType: 'text/html', headers: { 'content-security-policy': rules } }),
  );
  // No storage, no downloads, no full screen, no gamepad.
  const body = `<iframe sandbox="allow-scripts" allow="gamepad 'none'; fullscreen 'none'" src="https://game.test/" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`;
  await page.route('https://portfolio.test/', (route) => route.fulfill({ body, contentType: 'text/html' }));
  await page.goto('https://portfolio.test/');
  const inside = page.frame({ url: 'https://game.test/' })!;
  await expect(inside.getByText('Press any key')).toBeVisible({ timeout: 400_000 });
  await page.mouse.click(640, 360);
  await inside.getByRole('button', { name: /^Start/ }).click();
  await inside.getByRole('button', { name: 'Launch', exact: true }).click();
  await inside.waitForFunction(() => (window.sunward.session?.world.time ?? 0) > 0.5);
  await expect.poll(() => inside.evaluate(() => window.sunward.engine!.sound.player.level())).toBeGreaterThan(0.005);
  // Chrome notes that a frame may not take the keyboard before the first click. It gets it with that click.
  expect(game.problems.splice(0).filter((p) => !/focus-without-user-activation/.test(p))).toEqual([]);
});

test('an old browser without extra threads still has all sounds and music', async ({ game, page }) => {
  await page.addInitScript(() => {
    AudioWorklet.prototype.addModule = () => Promise.reject(new Error('not here'));
    window.Worker = class {
      constructor() {
        throw new Error('not here either');
      }
    } as unknown as typeof Worker;
  });
  await game.start();
  await expect.poll(() => page.evaluate(() => window.sunward.engine!.sound.player.level())).toBeGreaterThan(0.005);
  await page.evaluate(() => window.sunward.launch({ sector: 'rime', seed: 3 }));
  await game.inFlight();
  // The game says in the console why it sounds different. Nothing else may be there.
  expect(
    game.problems.splice(0).filter((p) => !/using the fallback|ScriptProcessorNode is deprecated/.test(p)),
  ).toEqual([]);
});
