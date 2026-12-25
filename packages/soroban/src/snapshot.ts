import { setTimeout as sleep } from 'node:timers/promises';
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

/** An answer came from another ledger than the one the snapshot is about. */
class LedgerMoved extends Error {
  readonly seen: number;

  constructor(seen: number) {
    super();
    this.seen = seen;
  }
}

/** How many times to repeat a call to a server that is behind. */
const CATCH_UPS = 6;

/**
 * Runs `read` so that everything it views comes from one ledger. A new ledger closes every few
 * seconds, and mixing two would give interest and prices that never coexisted. When one closes
 * midway the whole read starts over, so `read` must have no side effects.
 *
 * A public address often hides several servers, and some are a ledger behind the others. A call
 * that reaches one of those is repeated every `catchUp` milliseconds, instead of starting over.
 */
export async function snapshot<T>(
  transport: Transport,
  read: (view: View, ledger: LedgerInfo) => Promise<T>,
  { attempts = 8, catchUp = 400 }: { attempts?: number; catchUp?: number } = {},
): Promise<Snapshot<T>> {
  const history: string[] = [];
  for (let attempt = 0; attempt < attempts; attempt++) {
    const ledger = await transport.latestLedger();
    // Stops what is left of an attempt that failed, so that the next one does not wait behind it.
    const attemptIsOver = new AbortController();
    const view: View = async (call, decode) => {
      for (let repeats = 0; ; repeats++) {
        const { ledger: seen, value } = await transport
          .simulate(call, attemptIsOver.signal)
          .catch((error: unknown) => {
            // A refusal counts only in the ledger that it is about.
            if (error instanceof ContractError && error.ledger !== ledger.sequence) {
              return { ledger: error.ledger, value: null };
            }
            throw error;
          });
        if (seen === ledger.sequence && value !== null) return decode(value);
        if (seen > ledger.sequence || repeats === CATCH_UPS) throw new LedgerMoved(seen);
        await sleep(catchUp);
      }
    };
    try {
      return { ledger, value: await read(view, ledger) };
    } catch (error) {
      if (!(error instanceof LedgerMoved)) throw error;
      history.push(`${ledger.sequence} to ${error.seen}`);
    } finally {
      attemptIsOver.abort();
    }
  }
  throw new UnstableLedgerError(`the ledger changed during every read: ${history.join(', ')}`);
}

/**
 * Reads each value from whatever ledger is the latest. Only for what does not have to agree with
 * anything else, such as the name of a token.
 */
export const anyLedger =
  (transport: Transport): View =>
  async (call, decode) =>
    decode((await transport.simulate(call)).value);
