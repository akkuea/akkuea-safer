import { xdr } from '@stellar/stellar-sdk';
import type { ContractCall, LedgerInfo, Transport } from './transport.ts';

/** Everything one snapshot saw, as JSON. Replaying it repeats the read without a network. */
export interface Recording {
  readonly ledger: LedgerInfo;
  /** Contract, method and arguments, to the value returned, in base64 XDR. */
  readonly calls: Readonly<Record<string, string>>;
}

const keyOf = ({ contract, method, args = [] }: ContractCall) =>
  [contract, method, ...args.map((arg) => arg.toXdr('base64'))].join(' ');

/** Wraps a transport and keeps what passes through it. */
export function recorder(transport: Transport): Transport & { recording(): Recording } {
  let ledger: LedgerInfo | undefined;
  let calls: Record<string, string> = {};

  return {
    async latestLedger() {
      // A snapshot starts here, so an abandoned attempt leaves nothing behind.
      calls = {};
      ledger = await transport.latestLedger();
      return ledger;
    },
    async simulate(call) {
      // A late answer to an abandoned attempt must not land in the next one.
      const attempt = calls;
      const seen = await transport.simulate(call);
      attempt[keyOf(call)] = seen.value.toXdr('base64');
      return seen;
    },
    recording() {
      if (!ledger) throw new Error('nothing has been recorded');
      const sorted = Object.entries(calls).sort(([a], [b]) => (a < b ? -1 : 1));
      return { ledger, calls: Object.fromEntries(sorted) };
    },
  };
}

export function replay({ ledger, calls }: Recording): Transport {
  return {
    latestLedger: () => Promise.resolve(ledger),
    simulate: (call) => {
      const value = calls[keyOf(call)];
      return value === undefined
        ? Promise.reject(new Error(`not in the recording: ${call.method} on ${call.contract}`))
        : Promise.resolve({ ledger: ledger.sequence, value: xdr.ScVal.fromXdr(value, 'base64') });
    },
  };
}
