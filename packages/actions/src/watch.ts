import { readHealth } from './loan.ts';
import { checkNet, paymentsOf, termsOf, type NetTerms, type SafetyNet } from './net.ts';
import type { Receipt, Rehearsal, Testnet } from './testnet.ts';

/** What came out of looking after a loan once. */
export type Look =
  /** Health is above the limit, or nothing is owed. */
  | {
      readonly state: 'waiting';
      readonly health: bigint | null;
      /** What it would pay now. Less than all of it when the wallet does not hold that. */
      readonly units: bigint;
    }
  /** It fell below, and the safety net is in a ledger. */
  | {
      readonly state: 'sent';
      readonly health: bigint;
      readonly after: bigint | null;
      readonly receipt: Receipt;
      /** What it paid. */
      readonly units: bigint;
      /** Whether a liquidation had begun, and this called it off. */
      readonly calledOff: boolean;
    }
  /** The safety net would not work any more, or not now. */
  | { readonly state: Exclude<Rehearsal, 'works'>; readonly health: bigint | null };

/** Whether it is time: something is owed, and health is below the limit. */
export const isDue = (health: bigint | null, limit: bigint): boolean =>
  health !== null && health < limit;

/**
 * Looks at a loan once, and sends its safety net if it is time. Whoever runs this needs no
 * permission from the borrower, and gets none: all they can do is pay that debt. So several people
 * can watch the same loan. The network takes the net from whoever sends it first.
 */
export async function lookAfter(
  testnet: Pick<Testnet, 'reads' | 'rehearse' | 'sendNet'>,
  net: SafetyNet,
  terms: NetTerms = checkNet(net),
): Promise<Look> {
  const read = () => readHealth(testnet.reads, terms.loan, terms.owner);
  const health = await read();
  let { entry } = net;
  let rehearsal: Rehearsal = 'short';
  let calledOff = false;
  for (const payment of paymentsOf(net)) {
    ({ entry } = payment);
    rehearsal = await testnet.rehearse(entry);
    calledOff = rehearsal === 'auction' && payment.auction !== undefined;
    if (calledOff) {
      entry = payment.auction ?? entry;
      rehearsal = await testnet.rehearse(entry);
    }
    // Only an empty wallet is a reason to pay less. Whatever else is wrong is wrong with all of them.
    if (rehearsal !== 'short') break;
  }
  if (rehearsal !== 'works') return { state: rehearsal, health };
  const { units } = termsOf(entry);
  // Once a liquidation has begun it is late, whatever the limit was.
  if (health === null || !(calledOff || isDue(health, net.limit))) {
    return { state: 'waiting', health, units };
  }
  const receipt = await testnet.sendNet(entry);
  return { state: 'sent', health, after: await read(), receipt, units, calledOff };
}
