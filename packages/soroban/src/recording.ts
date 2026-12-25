import { xdr } from '@stellar/stellar-sdk';
import { ContractError, type ContractCall, type LedgerInfo, type Transport } from './transport.ts';

/** Everything one snapshot saw, as JSON. Replaying it repeats the read without a network. */
export interface Recording {
  readonly ledger: LedgerInfo;
  /**
   * Contract, method and arguments, to what the contract did: the value that it returned, in base64
   * XDR, or its refusal.
   */
  readonly calls: Readonly<Record<string, string | Refusal>>;
}

interface Refusal {
  readonly refused: number | null;
}

const keyOf = ({ contract, method, args = [] }: ContractCall) =>
  [contract, method, ...args.map((arg) => arg.toXdr('base64'))].join(' ');

/** Wraps a transport and keeps what passes through it. */
export function recorder(transport: Transport): Transport & { recording(): Recording } {
  let ledger: LedgerInfo | undefined;
  let calls: Record<string, string | Refusal> = {};

  return {
    async latestLedger() {
      // A snapshot starts here, so an abandoned attempt leaves nothing behind.
      calls = {};
      ledger = await transport.latestLedger();
      return ledger;
    },
    async simulate(call, signal) {
      // A late answer to an abandoned attempt must not land in the next one.
      const attempt = calls;
      try {
        const seen = await transport.simulate(call, signal);
        attempt[keyOf(call)] = seen.value.toXdr('base64');
        return seen;
      } catch (error) {
        if (error instanceof ContractError) attempt[keyOf(call)] = { refused: error.code };
        throw error;
      }
    },
    recording() {
      if (!ledger) throw new Error('nothing has been recorded');
      const sorted = Object.entries(calls).sort(([a], [b]) => (a < b ? -1 : 1));
      return { ledger, calls: Object.fromEntries(sorted) };
    },
  };
}

export function replay({ ledger, calls }: Recording): Transport {
  const answer = (call: ContractCall) => {
    const recorded = calls[keyOf(call)];
    if (recorded === undefined) {
      throw new Error(`not in the recording: ${call.method} on ${call.contract}`);
    }
    if (typeof recorded === 'string') return xdr.ScVal.fromXdr(recorded, 'base64');
    throw new ContractError(call, ledger.sequence, recorded.refused, 'refused when recorded');
  };
  return {
    latestLedger: () => Promise.resolve(ledger),
    // eslint-disable-next-line @typescript-eslint/require-await -- so that a throw rejects
    simulate: async (call) => ({ ledger: ledger.sequence, value: answer(call) }),
  };
}
