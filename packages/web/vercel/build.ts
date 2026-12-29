import { mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { HEADERS, QUESTIONS } from '../src/server/app.ts';
import { buildAssets } from '../src/server/assets.ts';

/**
 * Writes the web app the way Vercel takes a finished build: the pages as files, and one function
 * that answers questions. https://vercel.com/docs/build-output-api
 */
export async function buildForVercel(out: string): Promise<void> {
  await rm(out, { recursive: true, force: true });
  const put = async (path: string, body: Blob | string) => {
    await mkdir(`${out}/${path}`.replace(/\/[^/]*$/, ''), { recursive: true });
    await Bun.write(`${out}/${path}`, body);
  };

  const assets = await buildAssets();
  for (const [path, { body }] of assets) {
    await put(`static${path === '/' ? '/index.html' : path}`, body);
  }
  const hashed = [...assets].filter(([, asset]) => asset.hashed).map(([path]) => path);

  const { outputs } = await Bun.build({
    entrypoints: [fileURLToPath(new URL('./function.ts', import.meta.url))],
    // Bun builds it and Node.js runs it, because Bun on Vercel is still a beta.
    target: 'node',
    format: 'esm',
  });
  const [bundle] = outputs;
  if (!bundle) throw new Error('the function has no code');
  // The same function under each name, because Vercel finds a function by its path.
  for (const path of QUESTIONS) {
    await put(`functions${path}.func/index.mjs`, bundle);
    await put(
      `functions${path}.func/.vc-config.json`,
      JSON.stringify({
        runtime: 'nodejs24.x',
        handler: 'index.mjs',
        launcherType: 'Nodejs',
        // Longer than the app waits for the network.
        maxDuration: 60,
      }),
    );
  }

  await put(
    'config.json',
    JSON.stringify({
      version: 3,
      routes: [
        { src: '/.*', headers: HEADERS, continue: true },
        {
          src: `(?:${hashed.map((path) => path.replaceAll('.', '\\.')).join('|')})`,
          headers: { 'cache-control': 'public, max-age=31536000, immutable' },
          continue: true,
        },
        { handle: 'filesystem' },
      ],
    }),
  );
}

if (import.meta.main) {
  await buildForVercel(fileURLToPath(new URL('../../../.vercel/output', import.meta.url)));
}
