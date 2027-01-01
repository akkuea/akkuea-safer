#!/usr/bin/env bun
/**
 * Does what somebody does who only has the package: packs it, installs that file with npm in a new folder
 * outside this repository, checks the types of the examples and runs them with Node.js.
 *
 *   bun run try              the types, an alert on mainnet and a rescue on testnet
 *   bun run try --offline    only the installation and the types
 *   bun run try --page       the page too, in Chrome
 *   bun run try --published  all of it with the version that npm serves, instead of a file made here
 */
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { $ } from 'bun';
import { name, version } from './package.json';
import { pack } from './pack.ts';
import { snippetsOf } from './snippets.ts';
import { tryPage } from './try-page.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const asked = new Set(process.argv.slice(2));

const isPublished = asked.has('--published');
const source = isPublished ? `${name}@${version}` : await pack();
const place = await mkdtemp(join(tmpdir(), 'safer-'));
try {
  await cp(`${root}/examples`, place, { recursive: true });
  const bot = join(place, 'bot');
  // A version that was just published takes a moment to be everywhere.
  for (let tries = 1; ; tries++) {
    const { exitCode } =
      await $`npm install --no-audit --no-fund --prefer-online --loglevel error ${source}`
        .cwd(bot)
        .nothrow();
    if (exitCode === 0) break;
    if (!isPublished || tries === 10) throw new Error(`npm did not install ${source}`);
    await Bun.sleep(20_000);
  }
  // The code in the guides too, because that is what people copy.
  for (const guide of [
    'README.md',
    'packages/sdk/README.md',
    'docs/sdk.md',
    'docs/sdk-safety-nets.md',
  ]) {
    const snippets = snippetsOf(await Bun.file(`${root}/${guide}`).text());
    for (const [index, code] of snippets.entries()) {
      await Bun.write(join(bot, `${guide.replaceAll(/\W/g, '-')}-${index}.ts`), code);
    }
  }
  await $`npx tsc`.cwd(bot);
  await $`npx safer --help`.cwd(bot).quiet();
  // It gets as far as it can without the bot of somebody.
  const alerts = await $`npx safer alerts`
    .cwd(bot)
    .env({ ...process.env, TELEGRAM_BOT_TOKEN: 'nonsense' })
    .nothrow()
    .quiet();
  if (!alerts.stderr.includes('not the token of a bot')) throw new Error('it sets up no alerts');
  console.log(
    `PASS  It installs from ${isPublished ? `npm, as ${source}` : 'its file'}, and the types hold in the examples and the guides`,
  );

  if (!asked.has('--offline')) {
    // Accounts on XOXNO, until one owes something. What it says of somebody's loan stays out of the log.
    let alert = '';
    for (let account = 1; account <= 10 && !/health \d/.test(alert); account++) {
      alert = await $`node alert.ts ${account}`.cwd(bot).text();
    }
    if (!/health \d/.test(alert)) throw new Error('the alert said nothing');
    console.log('PASS  The alert reads a loan on mainnet');
    for (const protocol of ['xoxno', 'blend']) {
      const said = await $`node rescue.ts ${protocol}`.cwd(bot).text();
      if (!said.includes('Repaid at')) throw new Error(`nobody repaid: ${said}`);
      console.log(`PASS  A rescue on ${protocol}, from the package alone`);
      console.log(said.trimEnd().replace(/^/gm, '      '));
    }
  }
  if (asked.has('--page')) {
    await tryPage(join(place, 'page'), join(bot, 'node_modules'));
    console.log('PASS  A page of somebody else reads a loan and signs a safety net, in Chrome');
  }
} finally {
  await rm(place, { recursive: true, force: true });
}
