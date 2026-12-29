import { readHealth } from './loan.ts';
import { termsOf, type NetTerms, type SafetyNet } from './net.ts';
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
  terms: NetTerms = termsOf(net.entry),
): Promise<Look> {
  const read = () => readHealth(testnet.reads, terms.loan, terms.owner);
  const health = await read();
  const rehearsal = await testnet.rehearse(net.entry);
  if (rehearsal !== 'works') return { state: rehearsal, health };
  if (health === null || !isDue(health, net.limit)) return { state: 'waiting', health };
  const receipt = await testnet.sendNet(net.entry);
  return { state: 'sent', health, after: await read(), receipt };
}
