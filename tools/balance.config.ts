import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  root,
  resolve: { alias: { '@': resolve(root, 'src') } },
  test: {
    include: ['tools/balance.ts', 'tools/bosses.ts', 'tools/dps.ts', 'tools/endless.ts', 'tools/ladder.ts'],
    environment: 'node',
    silent: false,
    disableConsoleIntercept: true,
  },
});
