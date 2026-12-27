/**
 * The only file in this project that starts a browser.
 *
 * It is Playwright's headless shell, never the installed Chrome or Edge. When one of those starts with a new profile,
 * it asks Windows whether the account has an empty password. Windows counts that as a failed sign-in (event 4625), and
 * ten of them within ten minutes lock the account. The shell is a smaller program without a password manager.
 *
 * Start one browser for a whole run, and open a new page in it for every test, picture or window size.
 * It has to be installed once: npx playwright install chromium-headless-shell
 */
import { chromium, type Browser, type BrowserServer, type LaunchOptions } from 'playwright';

const { CI, GPU } = process.env;

/** The computers on GitHub have no graphics card. There the processor draws the 3D picture, and that takes longer. */
export const software = Boolean(CI) || GPU === 'none';

const graphics = software
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : [
      // Without this switch the shell never uses the graphics card.
      '--enable-gpu',
      ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
      // GPU=low is the slower chip inside the processor of a laptop.
      GPU === 'low' ? '--force_low_power_gpu' : '--force_high_performance_gpu',
    ];

const options = (sound: 'at once' | 'after a click'): LaunchOptions => ({
  channel: 'chromium-headless-shell',
  headless: true,
  args: [
    '--mute-audio',
    `--autoplay-policy=${sound === 'at once' ? 'no-user-gesture-required' : 'document-user-activation-required'}`,
    '--ignore-gpu-blocklist',
    ...graphics,
  ],
});

/** For a tool. Everything it does happens in this one browser. */
export const openBrowser = (): Promise<Browser> => chromium.launch(options('at once'));

/**
 * For the browser tests. All of them connect to this one browser, see e2e/browser.ts.
 * Test browsers usually allow sound at once. Here it has to wait for the first click, like for a real player.
 */
export const shareBrowser = (): Promise<BrowserServer> =>
  chromium.launchServer({ ...options('after a click'), handleSIGINT: false });
