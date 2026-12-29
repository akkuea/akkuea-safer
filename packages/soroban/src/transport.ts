import { Account, Contract, rpc, TransactionBuilder, type xdr } from '@stellar/stellar-sdk';
import { requestQueue, type RequestLimits } from './requests.ts';

export interface ContractCall {
  readonly contract: string;
  readonly method: string;
  readonly args?: readonly xdr.ScVal[];
}

export interface LedgerInfo {
  readonly sequence: number;
  /** When the ledger closed, in Unix seconds. */
  readonly closedAt: number;
}

/** The two network reads that Safer needs. Swappable, so tests can replay a recorded ledger. */
export interface Transport {
  latestLedger(): Promise<LedgerInfo>;
  /**
   * Runs a call without submitting it. `ledger` is the one whose state it saw. Once `signal` aborts,
   * nobody needs the answer, and a call that has not been sent yet never is.
   */
  simulate(call: ContractCall, signal?: AbortSignal): Promise<{ ledger: number; value: xdr.ScVal }>;
}

/** A contract refused a call. */
export class ContractError extends Error {
  override readonly name = 'ContractError';

  readonly call: ContractCall;
  /** The contract's own error number, when it gave one. */
  readonly code: number | null;
  /** The ledger whose state made it refuse. */
  readonly ledger: number;

  constructor(call: ContractCall, ledger: number, code: number | null, detail: string) {
    super(`${call.method} on ${call.contract} failed: ${detail}`);
    this.call = call;
    this.ledger = ledger;
    this.code = code;
  }
}

/** Simulation needs a source account but does not check that it exists. This one has no key. */
const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

const NO_TRANSACTION = '0'.repeat(64);

export function rpcTransport(options: {
  url: string;
  networkPassphrase: string;
  /** What the server puts up with. */
  limits?: RequestLimits;
  /** Milliseconds to wait for one answer. Without it, as long as it takes. */
  timeout?: number;
  /** Only for a server on this machine. */
  allowHttp?: boolean;
}): Transport {
  const server = new rpc.Server(options.url, {
    allowHttp: options.allowHttp ?? false,
    timeout: options.timeout ?? 0,
  });
  const send = requestQueue(options.limits);

  return {
    async latestLedger() {
      // Asking for the ledger itself returns megabytes, and a busy server refuses. Every answer
      // about a transaction says which ledger is the latest, even when there is no such transaction.
      const answer = await send(() => server.getTransaction(NO_TRANSACTION));
      return {
        sequence: answer.latestLedger,
        // The SDK types the time as a number but passes on the server's text.
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-conversion
        closedAt: Number(answer.latestLedgerCloseTime),
      };
    },

    async simulate(call, signal) {
      const transaction = new TransactionBuilder(new Account(NOBODY, '0'), {
        fee: '100',
        networkPassphrase: options.networkPassphrase,
      })
        .addOperation(new Contract(call.contract).call(call.method, ...(call.args ?? [])))
        .setTimeout(0)
        .build();
      const response = await send(() => server.simulateTransaction(transaction), signal);
      if (rpc.Api.isSimulationError(response)) {
        throw toContractError(call, response.latestLedger, response.error);
      }
      if (!response.result) throw new Error(`the server returned no result for ${call.method}`);
      return { ledger: response.latestLedger, value: response.result.retval };
    },
  };
}

function toContractError(call: ContractCall, ledger: number, error: string): ContractError {
  const [headline = error] = error.split('\n');
  const code = /Error\(Contract, #(\d+)\)/.exec(headline)?.[1];
  return new ContractError(call, ledger, code === undefined ? null : Number(code), headline);
}
