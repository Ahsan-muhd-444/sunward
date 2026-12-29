import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  root,
  resolve: { alias: { '@': resolve(root, 'src') } },
  test: {
    include: ['balance', 'bosses', 'dps', 'duel', 'endless', 'fair', 'ladder', 'tries'].map(
      (name) => `tools/${name}.ts`,
    ),
    environment: 'node',
    silent: false,
    disableConsoleIntercept: true,
  },
});
