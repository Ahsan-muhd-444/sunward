import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = ['e2e', 'tools', 'tests'].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts'))
    .map((name) => join(dir, name).replaceAll('\\', '/')),
);
const code = [...files, 'playwright.config.ts', '.github/workflows/check.yml', 'package.json']
  .filter((file) => file !== 'tests/tools/browser.test.ts')
  .map((file) => ({ file, text: readFileSync(file, 'utf8') }));
const filesWith = (what: RegExp): string[] => code.filter(({ text }) => what.test(text)).map(({ file }) => file);

/** Every start of the installed Chrome or Edge costs a failed Windows sign-in, and ten of them lock the account. */
describe('test browser', () => {
  it('is started in one place only', () => {
    expect(filesWith(/(chromium|firefox|webkit)\.launch/)).toEqual(['tools/browser.ts']);
  });

  it('is the headless shell and never an installed browser', () => {
    expect(filesWith(/channel:/)).toEqual(['tools/browser.ts']);
    expect(code.find(({ file }) => file === 'tools/browser.ts')!.text).toContain("channel: 'chromium-headless-shell'");
    expect(filesWith(/['"](chrome|msedge)(-beta|-dev|-canary)?['"]|chrome\.exe|msedge\.exe|executablePath/)).toEqual(
      [],
    );
  });
});
