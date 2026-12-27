import { chromium } from '@playwright/test';
import { shareBrowser } from '../tools/browser.ts';

/** What draws the 3D picture: the name of the graphics card, or SwiftShader if the processor has to do it. */
const painter = async (address: string): Promise<string> => {
  const browser = await chromium.connect(address);
  const page = await browser.newPage();
  const name = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'nothing';
  });
  await browser.close();
  return name;
};

/**
 * Starts the one browser that all tests share, and closes it after the last one. Playwright would otherwise start one
 * for every worker, and another one after every test that fails.
 */
export default async (): Promise<() => Promise<void>> => {
  const browser = await shareBrowser();
  const address = browser.wsEndpoint();
  process.env.TEST_BROWSER = address;
  console.log(`One browser for all tests: process ${browser.process().pid}, drawn by ${await painter(address)}`);
  return () => browser.close();
};
