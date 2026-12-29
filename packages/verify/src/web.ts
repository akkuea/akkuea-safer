#!/usr/bin/env bun
/**
 * Asks the web app about addresses that really hold loans, as a visitor would.
 *
 *   bun run verify:web [--network testnet|mainnet]
 *
 * Prints how many of the loans it found and how long the answers took, and never whose they are.
 * Fails when it misses a loan.
 */
import { parseArgs } from 'node:util';
import {
  connect,
  decode,
  encode,
  rpcTransport,
  snapshot,
  type Transport,
} from '@akkuea/safer-soroban';
import { positionTokens } from '@akkuea/safer-xoxno';
import { createApp } from '../../web/src/server/app.ts';
import { readConfig } from '../../web/src/server/config.ts';
import { createReader } from '../../web/src/server/reader.ts';
import { parse } from '../../web/src/shared/json.ts';
import type { Lookup } from '../../web/src/shared/loans.ts';
import { choose } from './choose.ts';
import { findBlendBorrowers, findXoxnoAccounts } from './discover.ts';
import { targets } from './targets.ts';

/** Loans to look for on each protocol. */
const SAMPLE = 4;

const { values } = parseArgs({ options: { network: { type: 'string', default: 'testnet' } } });
const { network } = values;
if (network !== 'testnet' && network !== 'mainnet') throw new Error(`unknown network: ${network}`);
const target = targets[network];
/** To find the loans, one server is enough. */
const finder = rpcTransport({
  url: target.rpcUrl,
  networkPassphrase: target.passphrase,
  limits: target.limits,
});
/** The app asks the servers that a visitor's lookup would. */
const { servers, readsAtOnce } = readConfig({ SAFER_NETWORK: network });
const live = connect(
  { passphrase: target.passphrase, servers },
  {
    onFailure: (server, error) => {
      console.log(`${server} failed: ${error instanceof Error ? error.name : 'error'}`);
    },
  },
);
/** How often each method was asked in one lookup, and the longest wait, to explain a slow one. */
const asked = new Map<string, { times: number; longest: number }>();
async function time<T>(name: string, answer: Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await answer;
  } finally {
    const { times, longest } = asked.get(name) ?? { times: 0, longest: 0 };
    asked.set(name, { times: times + 1, longest: Math.max(longest, performance.now() - start) });
  }
}
const transport: Transport = {
  latestLedger: () => time('ledger', live.latestLedger()),
  simulate: (call, signal) => time(call.method, live.simulate(call, signal)),
};
const handle = createApp({
  read: createReader(transport, network, { atOnce: readsAtOnce }),
  assets: new Map(),
  onError: (error) => {
    console.log(
      String(error).replace(/\b[GC][A-Z2-7]{55}\b/g, (address) => `${address.slice(0, 1)}…`),
    );
  },
});

/** Who holds the token of an account. */
const ownerOf = async (account: bigint): Promise<string> => {
  const { value } = await snapshot(finder, (view) =>
    view(
      {
        contract: positionTokens[network],
        method: 'owner_of',
        args: [encode.u32(Number(account))],
      },
      decode.address,
    ),
  );
  return value;
};

const accounts = choose(await findXoxnoAccounts(finder, target.controller), SAMPLE);
const borrowers = choose(
  (await findBlendBorrowers(finder, target.rpcUrl, target)).candidates.filter(({ pool }) =>
    target.pools.includes(pool.pool),
  ),
  SAMPLE,
);
const wanted = [
  ...(await Promise.all(
    accounts.map(async ({ id }) => ({ loan: `xoxno-${id}`, question: await ownerOf(id) })),
  )),
  ...accounts.slice(0, 1).map(({ id }) => ({ loan: `xoxno-${id}`, question: id.toString() })),
  ...borrowers.map(({ user, pool }) => ({ loan: `blend-${pool.pool}`, question: user })),
];

const seconds = (milliseconds: number) => `${(milliseconds / 1000).toFixed(1)} s`;
const names = new Set<string>();
const times: number[] = [];
let found = 0;
let beyond = 0;
for (const { loan, question } of wanted) {
  asked.clear();
  const start = performance.now();
  const request = new Request('http://safer.test/api/loans', { method: 'POST', body: question });
  const response = await handle(request);
  const took = performance.now() - start;
  times.push(took);
  const work = [...asked].map(
    ([name, { times: n, longest }]) => `${n} ${name} (${seconds(longest)})`,
  );
  console.log(
    `${loan.replace(/-.*/, '')}: ${response.status} in ${seconds(took)}, ${work.join(', ')}`,
  );
  if (!response.ok) continue;
  const { loans, leftOut } = parse(await response.text()) as Lookup;
  if (loans.some(({ id }) => id === loan)) found += 1;
  // An address with more accounts than the web app reads is told so.
  else if (leftOut > 0) beyond += 1;
  for (const { names: known } of loans) {
    for (const [asset, name] of Object.entries(known)) names.add(`${name} ${asset}`);
  }
}

console.log(
  `The web app found ${found} of ${wanted.length} loans on ${network}, and said that it left out ${beyond}`,
);
console.log(`Answers took ${seconds(Math.min(...times))} to ${seconds(Math.max(...times))}`);
console.log(`Assets, by the name the web app gives them:\n${[...names].sort().join('\n')}`);
process.exitCode = found + beyond === wanted.length && found > 0 ? 0 : 1;
