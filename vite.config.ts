import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { rolldown } from 'rolldown';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const root = fileURLToPath(new URL('.', import.meta.url));

const SCRIPTS: Record<string, string> = {
  'virtual:synth-worklet': 'src/audio/synth.worklet.ts',
  'virtual:sfx-worker': 'src/audio/sfx.worker.ts',
};

/**
 * Bundles the code for the other threads into strings, so the game can load it without another file.
 * That way it also works in the single-file build that opens with a double click.
 */
function inlineThreads(): Plugin {
  return {
    name: 'sunward:inline-threads',
    resolveId(id) {
      return id in SCRIPTS ? '\0' + id : undefined;
    },
    async load(id) {
      const file = SCRIPTS[id.slice(1)];
      if (id[0] !== '\0' || !file) return undefined;
      const bundle = await rolldown({ input: resolve(root, file), platform: 'browser' });
      const { output } = await bundle.generate({ format: 'iife', minify: true });
      for (const watched of bundle.watchFiles ? await bundle.watchFiles : []) this.addWatchFile(watched);
      await bundle.close();
      return `export default ${JSON.stringify(output[0].code)};`;
    },
  };
}

/** One file cannot point to other files: the icon moves into the page, and the phone app data is left out. */
function inlineIcon(): Plugin {
  return {
    name: 'sunward:inline-icon',
    transformIndexHtml(html) {
      const icon = readFileSync(resolve(root, 'public/favicon.svg'), 'utf8');
      return html
        .replace('./favicon.svg', `data:image/svg+xml,${encodeURIComponent(icon)}`)
        .replace(/\s*<link rel="(manifest|apple-touch-icon)"[^>]*>/g, '');
    },
  };
}

/**
 * When somebody sends the link of the game, chats and social networks show this title, text and picture.
 * They want complete addresses, so this needs to know where the website will be:
 * SITE=https://name.github.io/sunward/ npm run build
 */
function linkPreview(site: string | undefined): Plugin {
  return {
    name: 'sunward:link-preview',
    transformIndexHtml() {
      if (!site) return [];
      const tag = (property: string, content: string) => ({ tag: 'meta', attrs: { property, content } });
      return [
        tag('og:type', 'website'),
        tag('og:url', new URL(site).href),
        tag('og:title', 'Sunward'),
        tag('og:description', 'A 3D space shooter that runs in your browser. Break the shell around the sun.'),
        tag('og:image', new URL('preview.jpg', site).href),
        tag('og:image:width', '1200'),
        tag('og:image:height', '630'),
        { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
      ];
    },
  };
}

const LIBRARIES = [
  'three',
  'react',
  'react-dom',
  'scheduler',
  '@fontsource/b612',
  '@fontsource-variable/big-shoulders',
];

/** The licences of the libraries and typefaces say that they must travel with the game. */
function licences(single: boolean): Plugin {
  const text = (): string =>
    LIBRARIES.map(
      (name) => `${name}\n\n${readFileSync(resolve(root, 'node_modules', name, 'LICENSE'), 'utf8').trim()}\n`,
    ).join('\n\n');
  return {
    name: 'sunward:licences',
    apply: 'build',
    generateBundle() {
      if (!single) this.emitFile({ type: 'asset', fileName: 'licences.txt', source: text() });
    },
    transformIndexHtml(html) {
      return single
        ? `${html.trimEnd()}\n<!--\nThis game uses the following libraries and typefaces.\n\n${text()}-->\n`
        : html;
    },
  };
}

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    resolve: { alias: { '@': resolve(root, 'src') } },
    plugins: [
      react(),
      inlineThreads(),
      licences(single),
      ...(single ? [inlineIcon(), viteSingleFile()] : [linkPreview(process.env.SITE)]),
    ],
    publicDir: single ? false : 'public',
    build: {
      target: 'es2022',
      outDir: single ? 'play' : 'dist',
      emptyOutDir: true,
      assetsInlineLimit: single ? Number.MAX_SAFE_INTEGER : 4096,
      chunkSizeWarningLimit: 1200,
      // The libraries change rarely, so browsers can keep them when the game gets an update.
      rolldownOptions: single
        ? {}
        : {
            output: {
              codeSplitting: {
                groups: [
                  { name: 'three', test: /node_modules[\\/]three/ },
                  { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
                ],
              },
            },
          },
    },
    server: { port: 5173, strictPort: true },
    preview: { port: 4173, strictPort: true },
  };
});
