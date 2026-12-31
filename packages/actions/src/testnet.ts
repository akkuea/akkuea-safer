import {
  requestQueue,
  networks,
  rpcTransport,
  sleep,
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
import { sameDebt } from './authorize.ts';
import { attemptsWith, type Misuse } from './misuse.ts';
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
  /** A liquidation has begun on Blend, which now refuses every repayment that does not call it off. */
  | 'auction'
  /** The signature is not for this. Somebody changed it, or it was never signed. */
  | 'forged'
  | 'refused';

export class SendError extends Error {
  override readonly name = 'SendError';
}

/** It got into a ledger and failed there. Nothing changed, so it can be sent again. */
export class FailedInLedger extends SendError {}

/**
 * Does something again when it failed in a ledger, which happens when other people move the same market at
 * the same time. `act` has to prepare it anew. Two who wait the same would meet again, so nobody does.
 */
export async function insisting<T>(
  act: () => Promise<T>,
  { longestPause = 6_000 }: { readonly longestPause?: number } = {},
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await act();
    } catch (error) {
      if (!(error instanceof FailedInLedger) || attempt === TRIES) throw error;
      await sleep(Math.random() * longestPause);
    }
  }
}

const { passphrase, servers } = networks.testnet;

/** About 30 days. Protocols of ours refused a signature that lasted 180. */
export const LONGEST = 500_000;
/** Ledgers in a day, one every five seconds. */
export const DAY = 17_280;

/** What to offer for a place in the ledger, in stroops. Test money. */
const FEE = '100000';
/**
 * What to ask for of each resource, as a percentage of what the network says that a call needs. It says so
 * for the state of that moment, and a call that goes over by a single instruction fails. When health
 * falls, other people move the same market in the same ledger.
 */
const MARGIN = 130n;
/** How often to send a safety net that fails in a ledger, before giving up. */
const TRIES = 4;
/** How often to ask a server that did not answer. */
const ASKS = 5;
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

  /**
   * Asks again when the server did not answer, or does not know yet of an account that was just made.
   * Everything asked this way can be asked twice: a transaction that arrives twice counts once.
   */
  const patiently = async <T>(ask: () => Promise<T>): Promise<T> => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await ask();
      } catch (error) {
        // The library throws what the server said as it came, which is not always an error.
        if (attempt === ASKS) {
          throw error instanceof Error ? error : new SendError(messageIn(error), { cause: error });
        }
        await sleep(pause * attempt);
      }
    }
  };
  const accountOf = (address: string) => patiently(() => server.getAccount(address));
  const simulate = (transaction: Transaction) =>
    patiently(() => server.simulateTransaction(transaction));

  const build = (source: Account, operation: xdr.Operation) =>
    new TransactionBuilder(source, { fee: FEE, networkPassphrase: passphrase })
      .addOperation(operation)
      .setTimeout(PATIENCE)
      .build();

  /**
   * The most that the network takes in one transaction, which only changes when validators vote. It is
   * null when the server does not say, because a safety net must not wait for this.
   */
  let limits: Promise<Resources | null> | undefined;
  const most = () => {
    limits ??= readMost(server).catch(() => {
      limits = undefined;
      return null;
    });
    return limits;
  };

  /** Asks the network what a call needs, and puts it in the transaction. */
  const complete = async (transaction: Transaction): Promise<Transaction> => {
    const [simulated, limit] = await Promise.all([simulate(transaction), most()]);
    if (rpc.Api.isSimulationError(simulated)) throw new SendError(firstLine(simulated.error));
    return rpc.assembleTransaction(transaction, withMargin(simulated, limit)).build();
  };

  const send = async (transaction: Transaction): Promise<Receipt> => {
    const sent = await patiently(() => server.sendTransaction(transaction));
    if (sent.status !== 'PENDING' && sent.status !== 'DUPLICATE') {
      throw new SendError(`the network did not take it: ${sent.status}`);
    }
    const done = await patiently(() =>
      server.pollTransaction(sent.hash, { attempts: 40, sleepStrategy: () => pause }),
    );
    if (done.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
      throw new SendError(`transaction ${sent.hash}: no ledger has it yet`);
    }
    if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new FailedInLedger(`transaction ${sent.hash}: ${done.status}`);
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

  /**
   * Sends an authorization of somebody else, and pays the fee. One that fails in a ledger used up nothing,
   * so it goes again. If somebody else was faster, asking the network what it needs says so.
   */
  const sendFor = (entry: string): Promise<Receipt> =>
    inTurn(async () => {
      const key = await feePayer();
      for (let attempt = 1; ; attempt++) {
        const source = await accountOf(key.publicKey());
        const transaction = await complete(build(source, netOperation(entry)));
        transaction.sign(key);
        try {
          return await send(transaction);
        } catch (error) {
          if (!(error instanceof FailedInLedger) || attempt === TRIES) throw error;
        }
      }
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
      const source = await accountOf(owner);
      const transaction =
        'trust' in wanted
          ? build(source, Operation.changeTrust({ asset: toAsset(wanted.trust) }))
          : await complete(build(source, callOperation(wanted)));
      return { xdr: transaction.toXdr(), payload: toBase64(transaction.hash()) };
    },

    /** Sends a transaction that its owner signed. */
    submit: (signed: string): Promise<Receipt> => send(read(signed)),

    /**
     * Asks the protocol what it would need for a repayment, and leaves that ready to be signed in advance.
     * There is one thing to sign for each amount, the largest first. On Blend each has a second one after
     * it, for once a liquidation has begun. {@link makeNet} takes them in this order.
     */
    prepareNet: async (
      owner: string,
      call: ContractCall,
      ledgers: number,
      /** Smaller amounts of the same debt, in the smallest units of its token. */
      smaller: readonly bigint[] = [],
    ): Promise<readonly UnsignedNet[]> => {
      if (!Number.isInteger(ledgers) || ledgers < 1 || ledgers > LONGEST) {
        throw new RangeError(`a safety net lasts 1 to ${LONGEST} ledgers`);
      }
      // Nobody in particular sends it, so the protocol asks for the owner's authorization apart.
      const simulated = await simulate(build(new Account(NOBODY, '0'), callOperation(call)));
      if (rpc.Api.isSimulationError(simulated)) throw new SendError(firstLine(simulated.error));
      const [entry, ...others] = simulated.result?.auth ?? [];
      if (!entry || others.length > 0) throw new NetError('it needs more than one signature');
      const terms = termsOf(entry.toXdr('base64'));
      if (terms.owner !== owner) throw new NetError('it would be signed by somebody else');
      // The answer comes from a public server. Another amount, debt or loan is not what was asked for.
      if (!isSameCall(terms.call, call))
        throw new NetError('it is not the repayment that was asked for');
      const expires = simulated.latestLedger + ledgers;
      // The protocol was asked once. The others are the same call, written here with the same number:
      // another amount, or what Blend cannot be asked about before a liquidation begins.
      const amounts = [terms.units, ...smaller.toSorted((a, b) => (a < b ? 1 : -1))];
      return amounts
        .flatMap((units, index) => [
          index === 0 ? entry : sameDebt(entry, terms, units),
          ...(terms.loan.protocol === 'blend'
            ? [sameDebt(entry, terms, units, { stopsAuction: true })]
            : []),
        ])
        .map((each) => toBeSigned(each, expires));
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
      const simulated = await simulate(build(new Account(NOBODY, '0'), netOperation(entry)));
      if (!signed) return 'forged';
      if (!rpc.Api.isSimulationError(simulated)) return 'works';
      if (simulated.latestLedger >= expires) return 'expired';
      if (simulated.error.includes('Error(Auth, ExistingValue)')) return 'used';
      const said = firstLine(simulated.error);
      // Tokens of Stellar assets say 10 when a balance is too small, and 13 when there is none at all.
      if (/Error\(Contract, #1[03]\)/.test(said)) return 'short';
      if (said.includes('Error(Contract, #1212)')) return 'auction';
      return said.includes('Error(Auth, InvalidAction)') ? 'forged' : 'refused';
    },

    /**
     * Asks the network to take the signature of a safety net for what its owner never signed. Nothing is
     * sent, and `said` is what the network answered, or null if it would take it.
     */
    misuse: async (
      entry: string,
    ): Promise<readonly { readonly what: Misuse; readonly said: string | null }[]> =>
      Promise.all(
        attemptsWith(entry).map(async ({ what, entry: changed }) => {
          const asked = build(new Account(NOBODY, '0'), netOperation(changed));
          const simulated = await simulate(asked);
          const refused = rpc.Api.isSimulationError(simulated);
          return { what, said: refused ? firstLine(simulated.error) : null };
        }),
      ),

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

interface Resources {
  readonly instructions: number;
  readonly diskReadBytes: number;
  readonly writeBytes: number;
}

async function readMost(server: rpc.Server): Promise<Resources> {
  const keys = (
    ['configSettingContractComputeV0', 'configSettingContractLedgerCostV0'] as const
  ).map((id) =>
    xdr.LedgerKey.configSetting(
      new xdr.LedgerKeyConfigSetting({ configSettingId: xdr.ConfigSettingId[id] }),
    ),
  );
  const { entries } = await server.getLedgerEntries(...keys);
  let [instructions, diskReadBytes, writeBytes] = [0, 0, 0];
  for (const { val } of entries) {
    if (val.type !== 'configSetting') continue;
    const setting = val.configSetting;
    if (setting.type === 'configSettingContractComputeV0') {
      instructions = Number(setting.contractCompute.txMaxInstructions);
    } else if (setting.type === 'configSettingContractLedgerCostV0') {
      const { txMaxDiskReadBytes, txMaxWriteBytes } = setting.contractLedgerCost;
      [diskReadBytes, writeBytes] = [txMaxDiskReadBytes, txMaxWriteBytes];
    }
  }
  if (!instructions || !diskReadBytes || !writeBytes) {
    throw new SendError('the network did not say how much a transaction may take');
  }
  return { instructions, diskReadBytes, writeBytes };
}

/** Leaves room for what changes between asking the network and being in a ledger. */
function withMargin(
  simulated: rpc.Api.SimulateTransactionSuccessResponse,
  most: Resources | null,
): rpc.Api.SimulateTransactionSuccessResponse {
  const { resources, resourceFee } = simulated.transactionData.build();
  const more = (what: keyof Resources) =>
    Math.min(Number((BigInt(resources[what]) * MARGIN) / 100n), most?.[what] ?? Infinity);
  simulated.transactionData
    .setResources(more('instructions'), more('diskReadBytes'), more('writeBytes'))
    .setResourceFee(((resourceFee * MARGIN) / 100n).toString());
  return simulated;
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

function messageIn(thrown: unknown): string {
  const { message } = (thrown ?? {}) as { message?: unknown };
  return typeof message === 'string' ? message : 'the server did not answer';
}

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

/** Whether two calls are the same, down to the last argument. */
function isSameCall(one: ContractCall, other: ContractCall): boolean {
  const write = ({ contract, method, args = [] }: ContractCall) =>
    [contract, method, ...args.map((value) => value.toXdr('base64'))].join();
  return write(one) === write(other);
}

const firstLine = (error: string) => error.split('\n')[0] ?? error;

// Browsers have no Buffer, and what is signed here is short.
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
