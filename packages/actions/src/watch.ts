import { readHealth } from './loan.ts';
import { checkNet, type NetTerms, type SafetyNet } from './net.ts';
import type { Receipt, Rehearsal, Testnet } from './testnet.ts';

/** What came out of looking after a loan once. */
export type Look =
  /** Health is above the limit, or nothing is owed. */
  | { readonly state: 'waiting'; readonly health: bigint | null }
  /** It fell below, and the safety net is in a ledger. */
  | {
      readonly state: 'sent';
      readonly health: bigint;
      readonly after: bigint | null;
      readonly receipt: Receipt;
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
  let rehearsal = await testnet.rehearse(entry);
  const calledOff = rehearsal === 'auction' && net.auction !== undefined;
  if (calledOff) {
    entry = net.auction;
    rehearsal = await testnet.rehearse(entry);
  }
  if (rehearsal !== 'works') return { state: rehearsal, health };
  // Once a liquidation has begun it is late, whatever the limit was.
  if (health === null || !(calledOff || isDue(health, net.limit))) {
    return { state: 'waiting', health };
  }
  const receipt = await testnet.sendNet(entry);
  return { state: 'sent', health, after: await read(), receipt, calledOff };
}
