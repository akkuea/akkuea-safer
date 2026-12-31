import { fileURLToPath } from 'node:url';
import type { Asset } from './app.ts';

const at = (path: string) => fileURLToPath(new URL(`../client/${path}`, import.meta.url));

/** Bundles the pages, in memory. */
export async function buildAssets(): Promise<Map<string, Asset>> {
  const { outputs } = await Bun.build({
    entrypoints: [at('index.html')],
    minify: true,
    publicPath: '/',
    // Bun would put the fonts inside the style sheet, and the page would wait for them.
    external: ['*.woff2'],
  });
  const assets = new Map<string, Asset>();
  for (const output of outputs) {
    const name = output.path.replace(/^\.?\/?/, '');
    const isPage = name === 'index.html';
    assets.set(isPage ? '/' : `/${name}`, { body: output, hashed: !isPage });
  }
  // These keep their names: the style sheet asks for the fonts, and other sites for the picture.
  for (const [path, type] of [
    ['fonts/geist.woff2', 'font/woff2'],
    ['fonts/geist-mono.woff2', 'font/woff2'],
    ['fonts/archivo.woff2', 'font/woff2'],
    ['share.png', 'image/png'],
  ] as const) {
    assets.set(`/${path}`, {
      body: new Blob([await Bun.file(at(path)).bytes()], { type }),
      hashed: false,
    });
  }
  return assets;
}
