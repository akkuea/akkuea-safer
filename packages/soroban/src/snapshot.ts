import type { Decoder } from './decode.ts';
import { ContractError, type ContractCall, type LedgerInfo, type Transport } from './transport.ts';

/** Reads one contract value as of the snapshot's ledger. */
export type View = <T>(call: ContractCall, decode: Decoder<T>) => Promise<T>;

export interface Snapshot<T> {
  readonly ledger: LedgerInfo;
  readonly value: T;
}

/** The network closed ledgers faster than the reads could finish. */
export class UnstableLedgerError extends Error {
  override readonly name = 'UnstableLedgerError';
}

class LedgerMoved extends Error {}

/**
 * Runs `read` so that everything it views comes from one ledger. A new ledger closes every few
 * seconds, and mixing two would give interest and prices that never coexisted. When one closes
 * midway the whole read starts over, so `read` must have no side effects.
 */
export async function snapshot<T>(
  transport: Transport,
  read: (view: View, ledger: LedgerInfo) => Promise<T>,
  { attempts = 8 }: { attempts?: number } = {},
): Promise<Snapshot<T>> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const ledger = await transport.latestLedger();
    const view: View = async (call, decode) => {
      const seen = await transport.simulate(call).catch((error: unknown) => {
        // A refusal in a later ledger says nothing about this one.
        if (error instanceof ContractError && error.ledger !== ledger.sequence) {
          throw new LedgerMoved();
        }
        throw error;
      });
      if (seen.ledger !== ledger.sequence) throw new LedgerMoved();
      return decode(seen.value);
    };
    try {
      return { ledger, value: await read(view, ledger) };
    } catch (error) {
      if (!(error instanceof LedgerMoved)) throw error;
    }
  }
  throw new UnstableLedgerError(`no ledger stayed current through a read in ${attempts} attempts`);
}
