import { setTimeout as sleep } from 'node:timers/promises';
import {
  requestQueue,
  networks,
  rpcTransport,
  type ContractCall,
  type Transport,
} from '@akkuea/safer-soroban';
import {
  Account,
  Asset,
  authorizeEntry,
  buildAuthorizationEntryPreimage,
  Contract,
  hash,
  inspectAuthEntry,
  Keypair,
  Operation,
  rpc,
  TransactionBuilder,
  xdr,
  type Transaction,
} from '@stellar/stellar-sdk';
import { isCancel, NetError, nothingFor, termsOf, type NetTerms } from './net.ts';

/** Something to sign: in full, for a wallet that shows it, and the 32 bytes that a key signs. */
export interface ToSign {
  /** In base64. */
  readonly xdr: string;
  /** In base64. */
  readonly payload: string;
}

/** A safety net before its owner signs it. */
export interface UnsignedNet extends ToSign {
  /** The authorization that `xdr` is about, in base64. */
  readonly entry: string;
  readonly expires: number;
}

/** A transaction that is in a ledger. */
export interface Receipt {
  readonly hash: string;
  readonly ledger: number;
  /** What the contract answered, if one was called. */
  readonly value: xdr.ScVal | null;
}

/** What would happen if somebody sent a safety net now. */
export type Rehearsal =
  | 'works'
  /** Somebody already sent it, or its owner cancelled it. */
  | 'used'
  | 'expired'
  /** The owner's wallet does not hold what it promised to pay. */
  | 'short'
  | 'refused';

export class SendError extends Error {
  override readonly name = 'SendError';
}

const { passphrase, servers } = networks.testnet;

/** About 30 days. Protocols of ours refused a signature that lasted 180. */
export const LONGEST = 500_000;
/** Ledgers in a day, one every five seconds. */
export const DAY = 17_280;

/** What to offer for a place in the ledger, in stroops. Test money. */
const FEE = '100000';
/** Seconds in which a transaction has to be in a ledger. */
const PATIENCE = 180;

const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

export type Testnet = ReturnType<typeof createTestnet>;

/**
 * Everything of Safer that writes, and it only knows testnet: no option here leads to real money.
 * It never holds the key of a borrower. It prepares what they sign, and sends what they signed.
 */
export function createTestnet({
  url = servers[0].url,
  allowHttp = false,
  pause = 1_500,
}: {
  url?: string;
  allowHttp?: boolean;
  /** Milliseconds between two questions about the same thing. */
  pause?: number;
} = {}) {
  const server = new rpc.Server(url, { allowHttp });
  const reads: Transport = rpcTransport({
    url,
    allowHttp,
    networkPassphrase: passphrase,
    limits: servers[0].limits,
  });

  const build = (source: Account, operation: xdr.Operation) =>
    new TransactionBuilder(source, { fee: FEE, networkPassphrase: passphrase })
      .addOperation(operation)
      .setTimeout(PATIENCE)
      .build();

  /** Asks the network what a call needs, and puts it in the transaction. */
  const complete = async (transaction: Transaction): Promise<Transaction> => {
    const simulated = await server.simulateTransaction(transaction);
    if (rpc.Api.isSimulationError(simulated)) throw new SendError(firstLine(simulated.error));
    return rpc.assembleTransaction(transaction, simulated).build();
  };

  const send = async (transaction: Transaction): Promise<Receipt> => {
    const sent = await server.sendTransaction(transaction);
    if (sent.status !== 'PENDING' && sent.status !== 'DUPLICATE') {
      throw new SendError(`the network did not take it: ${sent.status}`);
    }
    const done = await server.pollTransaction(sent.hash, {
      attempts: 40,
      sleepStrategy: () => pause,
    });
    if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new SendError(`transaction ${sent.hash}: ${done.status}`);
    }
    return { hash: sent.hash, ledger: done.ledger, value: done.returnValue ?? null };
  };

  const callOperation = ({ contract, method, args = [] }: ContractCall) =>
    new Contract(contract).call(method, ...args);

  /** The call of a safety net, with the signature that allows it. */
  const netOperation = (entry: string): xdr.Operation => {
    const authorization = xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64');
    const made = authorization.rootInvocation.function;
    if (made.type !== 'sorobanAuthorizedFunctionTypeContractFn') {
      throw new NetError('it does not call a contract');
    }
    return Operation.invokeHostFunction({
      func: xdr.HostFunction.hostFunctionTypeInvokeContract(made.contractFn),
      auth: [authorization],
    });
  };

  /** Asks for free test money. The answer can come before the server knows of it. */
  const fund = async (address: string): Promise<void> => {
    try {
      await server.fundAddress(address);
    } catch (error) {
      for (let attempt = 1; ; attempt++) {
        const found = await server.getAccount(address).then(
          () => true,
          () => false,
        );
        if (found) return;
        if (attempt === 4) throw error;
        await sleep(pause);
      }
    }
  };

  /** Pays the fees of the nets that Safer sends. It is made when it is first needed, and owns nothing else. */
  let payer: Promise<Keypair> | undefined;
  const feePayer = () => {
    payer ??= (async () => {
      const key = Keypair.random();
      await fund(key.publicKey());
      return key;
    })().catch((error: unknown) => {
      payer = undefined;
      throw error;
    });
    return payer;
  };
  // Transactions of one account go one after another.
  const inTurn = requestQueue({ atOnce: 1, attempts: 1 });

  /** Sends an authorization of somebody else, and pays the fee. */
  const sendFor = (entry: string): Promise<Receipt> =>
    inTurn(async () => {
      const key = await feePayer();
      const source = await server.getAccount(key.publicKey());
      const transaction = await complete(build(source, netOperation(entry)));
      transaction.sign(key);
      return send(transaction);
    });

  return {
    reads,

    /** Opens an account with free test money. */
    fund,

    /** A transaction that calls a contract, or that lets the owner hold a token, for them to sign. */
    prepare: async (
      owner: string,
      wanted: ContractCall | { readonly trust: string },
    ): Promise<ToSign> => {
      const source = await server.getAccount(owner);
      const transaction =
        'trust' in wanted
          ? build(source, Operation.changeTrust({ asset: toAsset(wanted.trust) }))
          : await complete(build(source, callOperation(wanted)));
      return { xdr: transaction.toXdr(), payload: toBase64(transaction.hash()) };
    },

    /** Sends a transaction that its owner signed. */
    submit: (signed: string): Promise<Receipt> => send(read(signed)),

    /** Asks the protocol what it would need for a call, and leaves that ready to be signed in advance. */
    prepareNet: async (
      owner: string,
      call: ContractCall,
      ledgers: number,
    ): Promise<UnsignedNet> => {
      if (!Number.isInteger(ledgers) || ledgers < 1 || ledgers > LONGEST) {
        throw new RangeError(`a safety net lasts 1 to ${LONGEST} ledgers`);
      }
      // Nobody in particular sends it, so the protocol asks for the owner's authorization apart.
      const simulated = await server.simulateTransaction(
        build(new Account(NOBODY, '0'), callOperation(call)),
      );
      if (rpc.Api.isSimulationError(simulated)) throw new SendError(firstLine(simulated.error));
      const [entry, ...others] = simulated.result?.auth ?? [];
      if (!entry || others.length > 0) throw new NetError('it needs more than one signature');
      const text = entry.toXdr('base64');
      if (termsOf(text).owner !== owner) throw new NetError('it would be signed by somebody else');
      return toBeSigned(entry, simulated.latestLedger + ledgers);
    },

    /**
     * Prepares the way back. Stellar takes the number in a signature once, whatever it signs. So the
     * owner signs the number of the safety net again, on a payment of nothing to themselves, and once
     * that is in a ledger the net is worthless.
     */
    prepareCancel: (entry: string): UnsignedNet => {
      const { owner, expires } = termsOf(entry);
      const { credentials } = xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64');
      const rootInvocation = new xdr.SorobanAuthorizedInvocation({
        function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
          nothingFor(owner),
        ),
        subInvocations: [],
      });
      return toBeSigned(
        new xdr.SorobanAuthorizationEntry({ credentials, rootInvocation }),
        expires,
      );
    },

    /** Whether a safety net would work if somebody sent it now. */
    rehearse: async (entry: string): Promise<Rehearsal> => {
      const { expires, signed } = termsOf(entry);
      const simulated = await server.simulateTransaction(
        build(new Account(NOBODY, '0'), netOperation(entry)),
      );
      if (!signed) return 'refused';
      if (!rpc.Api.isSimulationError(simulated)) return 'works';
      if (simulated.latestLedger >= expires) return 'expired';
      if (simulated.error.includes('Error(Auth, ExistingValue)')) return 'used';
      return isShort(simulated.error) ? 'short' : 'refused';
    },

    /** Sends a safety net, and pays the fee. */
    sendNet: async (entry: string): Promise<Receipt & { readonly terms: NetTerms }> => {
      const terms = termsOf(entry);
      return { ...(await sendFor(entry)), terms };
    },

    /** Sends what {@link signNet} made of a cancellation, and pays the fee. */
    sendCancel: async (entry: string): Promise<Receipt> => {
      if (!isCancel(entry)) throw new NetError('this does not cancel a safety net');
      return sendFor(entry);
    },
  };
}

const toBeSigned = (entry: xdr.SorobanAuthorizationEntry, expires: number): UnsignedNet => {
  const preimage = buildAuthorizationEntryPreimage(entry, expires, passphrase);
  return {
    entry: entry.toXdr('base64'),
    expires,
    xdr: preimage.toXdr('base64'),
    payload: toBase64(hash(preimage.toXdr())),
  };
};

const toAsset = (name: string): Asset => {
  const [code = '', issuer] = name.split(':');
  return new Asset(code, issuer);
};

function read(signed: string): Transaction {
  const transaction = TransactionBuilder.fromXdr(signed, passphrase);
  if ('innerTransaction' in transaction) throw new SendError('not a plain transaction');
  return transaction;
}

/** Puts a signature of `address` on a transaction, for keys that sign and know nothing of Stellar. */
export function signTransaction(prepared: string, address: string, signature: string): string {
  const transaction = read(prepared);
  transaction.addSignature(address, signature);
  return transaction.toXdr();
}

/** Puts the owner's signature on a safety net, or on its cancellation. A wrong one throws. */
export async function signNet(
  { entry, expires }: Pick<UnsignedNet, 'entry' | 'expires'>,
  signature: string,
): Promise<string> {
  const authorization = xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64');
  const { address } = inspectAuthEntry(authorization);
  const signed = await authorizeEntry(
    authorization,
    () => Promise.resolve({ signature: fromBase64(signature), publicKey: address ?? '' }),
    expires,
    passphrase,
  );
  return signed.toXdr('base64');
}

/** Tokens of Stellar assets say 10 when a balance is too small, and 13 when there is none at all. */
const isShort = (error: string) => /Error\(Contract, #1[03]\)/.test(error.split('\n')[0] ?? '');
const firstLine = (error: string) => error.split('\n')[0] ?? error;

const toBase64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const fromBase64 = (text: string) => new Uint8Array(Buffer.from(text, 'base64'));
