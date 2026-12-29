import { defineConfig } from '@playwright/test';
import { software } from './tools/browser.ts';

const ci = Boolean(process.env.CI);

/** The tests play the finished build, not the development server. */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/browser.ts',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: ci,
  workers: software ? 1 : 3,
  timeout: software ? 900_000 : 120_000,
  expect: { timeout: software ? 180_000 : 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4173',
    // No test starts a browser. They all connect to the one from e2e/browser.ts.
    connectOptions: { wsEndpoint: process.env.TEST_BROWSER ?? 'missing' },
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'computer',
      testIgnore: ['**/phone.spec.ts', '**/bars.spec.ts'],
      use: { viewport: { width: 1280, height: 720 } },
    },
    {
      name: 'phone',
      testMatch: ['**/phone.spec.ts', '**/bars.spec.ts', '**/shapes.spec.ts', '**/readable.spec.ts'],
      use: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    },
  ],
  webServer: {
    command: 'npm run build && npm run build:single && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !ci,
    timeout: 120_000,
  },
});
