import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: { alias: { '@': resolve(root, 'src') } },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Some tests calculate a minute of music or a whole flight. A slow computer is no reason to fail.
    testTimeout: 60_000,
  },
});
