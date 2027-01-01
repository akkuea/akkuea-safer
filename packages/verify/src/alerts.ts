#!/usr/bin/env bun
/**
 * Does an alert reach a phone? Opens a loan on testnet, has the command watch its safety net, makes the
 * loan fall, and reads what arrived at ntfy.sh, under a name that nobody else can guess.
 *
 *   bun run verify:alerts [xoxno|blend]
 */
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createTestnet, DAY, netToText, readLoan } from '@akkuea/safer-actions';
import { parseWad } from '@akkuea/safer-core';
import { createBorrower } from './borrower.ts';

const protocol = process.argv[2] === 'blend' ? 'blend' : 'xoxno';
const address = `https://ntfy.sh/safer-${randomUUID()}`;

/** What the phone of that person would show by now. */
async function received(): Promise<string[]> {
  const lines = (await (await fetch(`${address}/json?poll=1`)).text()).split('\n');
  return lines
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as { event: string; message?: string })
    .flatMap(({ event, message }) => (event === 'message' && message ? [message] : []));
}

async function waitFor(words: string): Promise<string> {
  for (let tries = 0; tries < 60; tries++) {
    const message = (await received()).find((text) => text.includes(words));
    if (message !== undefined) return message;
    await sleep(3_000);
  }
  throw new Error(`no alert said: ${words}`);
}

const testnet = createTestnet();
const borrower = createBorrower(testnet);
const { loan } = await borrower.open(protocol);
const { account } = await readLoan(testnet.reads, loan, borrower.owner);
const [debt] = account.position.debt;
if (!debt) throw new Error('nothing is owed');
// The token has seven decimals, and amounts here have eighteen.
const quarter = debt.amount / 4n / 10n ** 11n;
const net = await borrower.signAhead(loan, quarter, { limit: parseWad('1.2'), ledgers: DAY });

const command = fileURLToPath(new URL('../../cli/src/main.ts', import.meta.url));
// The loan opens with a health of 1.30, so it is already close to a warning at 1.35.
const env = { ...process.env, SAFER_ALERTS: address };

// Following a loan signs nothing, so it is also for mainnet. Here it is low from the start.
const which = loan.protocol === 'xoxno' ? loan.account : borrower.owner;
const args = ['follow', protocol, which, '--once', '--warn', '1.35'];
const follower = Bun.spawnSync(['bun', command, ...args], { env, stderr: 'inherit' });
if (follower.exitCode !== 1) throw new Error('nobody would hear that health is low');
console.log(`PASS  It says what would fix a loan: ${await waitFor('brings health to 1.50')}`);

// The same with only the address, which finds every loan of that person.
const everything = ['follow', borrower.owner, '--once', '--warn', '1.35'];
const finder = Bun.spawnSync(['bun', command, ...everything], { env, stderr: 'inherit' });
if (finder.exitCode !== 1) throw new Error('it did not find the loan by its owner');
console.log(`PASS  It finds the loans of an address: ${await waitFor(', on testnet: health is')}`);

const watcher = Bun.spawn(
  ['bun', command, 'watch', netToText(net), '--every', '5', '--warn', '1.35'],
  { env, stdout: 'inherit', stderr: 'inherit' },
);
try {
  console.log(`PASS  It said that it began: ${await waitFor('Watching')}`);
  console.log(`PASS  It warned before the limit: ${await waitFor('Its safety net pays below')}`);
  await borrower.fall(loan);
  console.log(`PASS  It said what it paid: ${await waitFor('Repaid')}`);
  if ((await watcher.exited) !== 0) throw new Error('the command did not end well');

  // On mainnet the loan is somebody's, so nothing that it says goes into this log.
  if (protocol === 'xoxno') {
    let answer = '';
    for (let account = 1; account <= 10 && !/^Health \d/.test(answer); account++) {
      const mainnet = [String(account), '--network', 'mainnet', '--once'];
      const read = Bun.spawnSync(['bun', command, 'follow', 'xoxno', ...mainnet]);
      answer = read.stdout.toString();
    }
    if (!/^Health \d/.test(answer)) throw new Error('it read no real loan');
    console.log('PASS  It follows a loan on mainnet');
  }
} finally {
  watcher.kill();
  await borrower.settle(loan);
}
