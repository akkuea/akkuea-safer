import { connect, networks, sleep, type Server, type Transport } from '@akkuea/safer-soroban';
import { StrKey } from '@stellar/stellar-sdk';
import type { Loan, Lookup } from './loans.ts';
import { createReader } from './reader.ts';

export interface SaferOptions {
  /** Where to read. Mainnet, unless told otherwise. */
  readonly network?: 'testnet' | 'mainnet';
  /**
   * Stellar RPC servers to ask, in order: the next one when one fails. Public ones that need no account,
   * unless told otherwise. Whoever serves many people should bring their own.
   */
  readonly servers?: readonly [Server, ...Server[]];
  /** Hears about each server that failed, though another one may have answered. */
  readonly onFailure?: (server: string, error: unknown) => void;
  /** Asks something else than an RPC server. For tests. */
  readonly transport?: Transport;
}

/** What went on while somebody followed a loan. */
export type Seen =
  | { readonly ok: true; readonly lookup: Lookup }
  /** Nobody answered this time. The next look may work. */
  | { readonly ok: false; readonly error: unknown };

export interface FollowOptions {
  /** Milliseconds between two looks. A minute, unless told otherwise. */
  readonly every?: number;
  /** Stops it. */
  readonly signal?: AbortSignal;
}

/**
 * Reads loans on XOXNO Lending and Blend v2.1 straight from their contracts. It only reads, holds no key,
 * and every value of a loan is from one ledger.
 */
export function createSafer({
  network = 'mainnet',
  servers = networks[network].servers,
  onFailure,
  transport = connect({ ...networks[network], servers }, onFailure ? { onFailure } : {}),
}: SaferOptions = {}) {
  const read = createReader(transport, network);

  /** The loans of an address, on both protocols. */
  const loansOf = async (address: string): Promise<Lookup> => {
    insistOnAddress(address);
    return read({ kind: 'address', address });
  };

  return {
    network,
    loansOf,

    /** A loan on XOXNO by its number, or null when it holds nothing. */
    xoxnoLoan: async (account: bigint | number): Promise<Loan | null> => {
      const { loans } = await read({ kind: 'account', account: BigInt(account).toString() });
      return loans[0] ?? null;
    },

    /** Looks at the loans of an address again and again, until somebody stops it. */
    async *follow(
      address: string,
      { every = 60_000, signal }: FollowOptions = {},
    ): AsyncGenerator<Seen, void, void> {
      insistOnAddress(address);
      while (!signal?.aborted) {
        yield await loansOf(address).then(
          (lookup) => ({ ok: true, lookup }) as const,
          (error: unknown) => ({ ok: false, error }) as const,
        );
        await pause(every, signal);
      }
    },
  };
}

export type Safer = ReturnType<typeof createSafer>;

function insistOnAddress(text: string): void {
  if (!StrKey.isValidEd25519PublicKey(text) && !StrKey.isValidContract(text)) {
    throw new TypeError(`not a Stellar address: ${text}`);
  }
}

/** Waits, or less when somebody stops it. */
export const pause = (milliseconds: number, signal?: AbortSignal): Promise<void> =>
  signal === undefined
    ? sleep(milliseconds)
    : new Promise((done) => {
        const stop = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', stop);
          done();
        };
        const timer = setTimeout(stop, milliseconds);
        signal.addEventListener('abort', stop);
        if (signal.aborted) stop();
      });
