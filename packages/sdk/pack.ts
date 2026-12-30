#!/usr/bin/env bun
/**
 * Writes the package as npm takes it, in `dist/`, and packs it to see what is in it. It publishes nothing.
 *
 * The packages of this repository import each other by name. Whoever installs Safer gets one package, so
 * here every such name becomes a path. The code is not bundled or made smaller: people can read it.
 */
import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { $ } from 'bun';
import source from './package.json' with { type: 'json' };
import { picturesAt } from './pictures.ts';
import { relink } from './relink.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('../..', import.meta.url));
const build = `${here}build`;
const out = `${here}dist`;

/** Packs it, and returns where the file is. */
export async function pack(): Promise<string> {
  await rm(build, { recursive: true, force: true });
  await rm(out, { recursive: true, force: true });
  await $`bunx tsc -p ${here}tsconfig.build.json`;

  for (const path of await readdir(build, { recursive: true })) {
    if (!/\.(?:js|d\.ts)$/.test(path)) continue;
    // From core/src/fixed.js to core/fixed.js.
    const file = path.replace('/src/', '/');
    const code = await Bun.file(`${build}/${path}`).text();
    await Bun.write(
      `${out}/${file}`,
      relink(code, file).replace('#!/usr/bin/env bun', '#!/usr/bin/env node'),
    );
  }
  await rm(build, { recursive: true, force: true });

  const at = (file: string) => ({ types: `./${file}.d.ts`, default: `./${file}.js` });
  const { name, version, description, license, type, dependencies } = source;
  const manifest = {
    name,
    version,
    description,
    keywords: ['stellar', 'soroban', 'lending', 'liquidation', 'health factor', 'blend', 'xoxno'],
    homepage: 'https://github.com/akkuea/akkuea-safer#readme',
    bugs: 'https://github.com/akkuea/akkuea-safer/issues',
    repository: {
      type: 'git',
      url: 'git+https://github.com/akkuea/akkuea-safer.git',
      directory: 'packages/sdk',
    },
    license,
    type,
    sideEffects: ['./cli/main.js'],
    engines: { node: '>=22.12' },
    exports: {
      '.': at('sdk/index'),
      './math': at('sdk/math'),
      './practice': at('sdk/practice'),
      './package.json': './package.json',
    },
    bin: { safer: 'cli/main.js' },
    dependencies: { '@stellar/stellar-sdk': dependencies['@stellar/stellar-sdk'] },
    publishConfig: { access: 'public' },
  };
  await Bun.write(`${out}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  const guide = await Bun.file(`${here}README.md`).text();
  await Bun.write(`${out}/README.md`, picturesAt(guide, version));
  await cp(`${root}LICENSE`, `${out}/LICENSE`);

  await mkdir(`${root}dist`, { recursive: true });
  const file = (await $`npm pack --silent --pack-destination ${root}/dist`.cwd(out).text()).trim();
  return `${root}dist/${file}`;
}

if (import.meta.main) {
  const file = await pack();
  await $`tar -tzf ${file}`;
  console.log(`\n${file}`);
}
