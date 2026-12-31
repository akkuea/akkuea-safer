#!/usr/bin/env bun
/**
 * A whole rescue on testnet that writes to you, where `safer alerts` or SAFER_ALERTS says. It opens a loan
 * with free test money, has the command watch its safety net, makes the loan fall, and gives the money back.
 * Whether the messages arrived is for you to see: it cannot read your chat, and it never prints where it is.
 *
 *   bun run try:alerts [xoxno|blend]
 */
import { fileURLToPath } from 'node:url';
import { createTestnet, DAY, netToText, readLoan } from '@akkuea/safer-actions';
import { parseWad } from '@akkuea/safer-core';
import { tellAt } from '../../cli/src/alerts.ts';
import { addressIn } from '../../cli/src/keep.ts';
import { createBorrower } from './borrower.ts';

const [protocol = 'xoxno'] = process.argv.slice(2);

/** Runs the command until its net pays, and calls `ready` once it has looked twice, so it has warned. */
async function watching(net: string, ready: () => Promise<unknown>): Promise<void> {
  const command = fileURLToPath(new URL('../../cli/src/main.ts', import.meta.url));
  // The loan opens with a health of 1.30, so it is already close to a warning at 1.35.
  const watcher = Bun.spawn(['bun', command, 'watch', net, '--every', '5', '--warn', '1.35'], {
    stderr: 'inherit',
  });
  const giveUp = setTimeout(() => {
    watcher.kill();
  }, 180_000);
  try {
    let said = '';
    let falling: Promise<unknown> | undefined;
    const decoder = new TextDecoder();
    for await (const chunk of watcher.stdout) {
      const text = decoder.decode(chunk, { stream: true });
      process.stdout.write(text);
      said += text;
      if ((said.match(/^Health /gm)?.length ?? 0) >= 2) {
        falling ??= ready().catch((error: unknown) => {
          watcher.kill();
          throw error;
        });
      }
    }
    await falling;
    if ((await watcher.exited) !== 0) throw new Error('the rescue did not end well');
    if (said.includes('Could not send an alert')) throw new Error('not every message was sent');
  } finally {
    clearTimeout(giveUp);
    watcher.kill();
  }
}

try {
  if (protocol !== 'xoxno' && protocol !== 'blend')
    throw new Error(`unknown protocol: ${protocol}`);
  const address = await addressIn(process.env);
  if (!address) throw new Error('nowhere to write to you yet. Run this first: bun safer alerts');
  // Says now that the address is wrong, and not after opening a loan.
  tellAt(address);

  console.log(`Opening a loan on ${protocol}, on testnet. It takes about a minute.`);
  const testnet = createTestnet();
  const borrower = createBorrower(testnet);
  const { loan } = await borrower.open(protocol);
  try {
    const { account } = await readLoan(testnet.reads, loan, borrower.owner);
    const [debt] = account.position.debt;
    if (!debt) throw new Error('nothing is owed');
    // The token has seven decimals, and amounts here have eighteen.
    const quarter = debt.amount / 4n / 10n ** 11n;
    const net = await borrower.signAhead(loan, quarter, { limit: parseWad('1.2'), ledgers: DAY });
    await watching(netToText(net), () => {
      console.log('Now it falls: its owner takes collateral out.');
      return borrower.fall(loan);
    });
  } finally {
    await borrower.settle(loan);
  }
  console.log(`
The rescue is done, and the test money went back. Three messages were sent. See that you have them:
  1. Watching …           when it began
  2. … health is 1.30 …   when it was close to the limit
  3. … Repaid …           when the safety net paid`);
} catch (error) {
  console.error(`try:alerts: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
