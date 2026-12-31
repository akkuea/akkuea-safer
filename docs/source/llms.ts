#!/usr/bin/env bun
/**
 * Writes `llms.txt`, the index of this repository for language models, in the format of https://llmstxt.org.
 * The pages come from the menu of the documentation. On its own site, Mintlify makes another one from the same.
 *
 *   bun run llms
 */
import menu from '../docs.json' with { type: 'json' };
import { readGroups, REPO, root } from './pages.ts';

const RAW = REPO.replace('github.com', 'raw.githubusercontent.com') + '/main';

/** Where to begin in the code, and what each file answers. */
const CODE: readonly (readonly [path: string, says: string])[] = [
  ['packages/core/src/position.ts', 'What a position is, and its health factor'],
  ['packages/core/src/scenario.ts', 'How far a price can move before liquidation'],
  ['packages/core/src/remedy.ts', 'What to repay or add to reach a health'],
  ['packages/soroban/src/snapshot.ts', 'Reads every value of a loan at one ledger'],
  ['packages/xoxno/src/account.ts', 'Reads an account of XOXNO, with the rounding of its contract'],
  [
    'packages/blend/src/account.ts',
    'Values a position on Blend, with the rounding of its contract',
  ],
  ['packages/actions/src/net.ts', 'What makes a safety net valid, and everything it refuses'],
  ['packages/actions/src/watch.ts', 'When a safety net is sent'],
  ['packages/actions/src/testnet.ts', 'The only file that sends transactions, on testnet'],
  ['packages/sdk/src/index.ts', 'Everything that the package exports'],
  ['packages/verify/src/judge.ts', 'The claims that `bun run judge` checks on Stellar'],
  ['packages/verify/src/evidence.json', 'The transactions of the rescues, as Stellar gave them'],
];

export async function renderLlms(): Promise<string> {
  const groups = (await readGroups()).map(({ name, pages }) => [
    `## ${name}`,
    ...pages.map(
      ({ name: file, title, description }) =>
        `- [${title}](${RAW}/docs/${file}.md): ${description}`,
    ),
  ]);
  const sections = [
    [`# ${menu.name}`],
    [`> ${menu.description}`],
    [
      'Safer is a web app, a command and an npm package, `@akkuea/safer`, in TypeScript. It has no smart contract of its own.',
      'It reads loans on Stellar mainnet and testnet. What signs and sends works on testnet only.',
      'It has had no outside audit and has no users yet. Every claim is listed with its test, its transaction and what it does not show in [Claims and proof](' +
        `${RAW}/docs/claims.md).`,
    ],
    [
      `- Source: ${REPO}`,
      '- Web app: https://safer.acachete.xyz',
      '- Documentation: https://akkuea.mintlify.site',
      '- Package: https://www.npmjs.com/package/@akkuea/safer',
      '- Check it: `git clone`, `bun install`, `bun run check` without a network, and `bun run judge` against Stellar',
    ],
    ...groups,
    ['## Code', ...CODE.map(([path, says]) => `- [${path}](${RAW}/${path}): ${says}`)],
    [
      '## Optional',
      `- [README](${RAW}/README.md): The same project in one long page, with the transactions of two rescues`,
      `- [Contributing](${RAW}/CONTRIBUTING.md): The rules of the code, and what each package does`,
      `- [Examples](${RAW}/examples/README.md): Two programs that use only the package`,
    ],
  ];
  return `${sections.map((lines) => lines.join('\n')).join('\n\n')}\n`;
}

if (import.meta.main) await Bun.write(`${root}/llms.txt`, await renderLlms());
