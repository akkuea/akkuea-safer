import type { xdr } from '@stellar/stellar-sdk';
import type { LedgerInfo, Transport } from './transport.ts';

/** What each call returns, by `contract method`. */
export type Answers = Readonly<Record<string, xdr.ScVal>>;

/** A network frozen at one ledger, for tests of how an adapter reads a given answer. */
export function frozenNetwork(ledger: LedgerInfo, answers: Answers): Transport {
  return {
    latestLedger: () => Promise.resolve(ledger),
    simulate({ contract, method }) {
      const value = answers[`${contract} ${method}`];
      return value
        ? Promise.resolve({ ledger: ledger.sequence, value })
        : Promise.reject(new Error(`unexpected call: ${method} on ${contract}`));
    },
  };
}
