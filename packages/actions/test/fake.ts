import { encode, networks, type ContractCall } from '@akkuea/safer-soroban';
import { vaults } from '@akkuea/safer-xoxno';
import {
  Address,
  buildAuthorizationEntryPreimage,
  hash,
  inspectAuthEntry,
  Keypair,
  Operation,
  Account,
  scValToNative,
  SorobanDataBuilder,
  StrKey,
  TransactionBuilder,
  xdr,
  type Transaction,
} from '@stellar/stellar-sdk';

const { passphrase } = networks.testnet;

/** XDR is numbers of four bytes, so the smallest valid answers are easier to write than to build. */
const words = (...numbers: (number | Uint8Array)[]) =>
  Buffer.concat(
    numbers.map((part) => {
      if (typeof part !== 'number') return part;
      const word = Buffer.alloc(4);
      word.writeUInt32BE(part);
      return word;
    }),
  ).toString('base64');
/** A transaction that succeeded, and whose contract answered nothing. */
const META = words(3, 0, 0, 0, 0, 1, 0, 0, 1, 0);
const RESULT = words(0, 0, 0, 0, 0);
const accountEntry = (address: string) =>
  words(0, 0, StrKey.decodeEd25519PublicKey(address), 0, 1e9, 0, 7, 0, 0, 0, 0, 0x01000000, 0, 0);
/** What the network says about the most that a transaction may take. */
function limitEntry(name: string, instructions: number): string {
  const setting = name.includes('Compute')
    ? xdr.ConfigSettingEntry.configSettingContractComputeV0(
        new xdr.ConfigSettingContractComputeV0({
          ledgerMaxInstructions: 10_000_000n,
          txMaxInstructions: BigInt(instructions),
          feeRatePerInstructionsIncrement: 1n,
          txMemoryLimit: 1,
        }),
      )
    : xdr.ConfigSettingEntry.configSettingContractLedgerCostV0(
        new xdr.ConfigSettingContractLedgerCostV0({
          ledgerMaxDiskReadEntries: 1,
          ledgerMaxDiskReadBytes: 1,
          ledgerMaxWriteLedgerEntries: 1,
          ledgerMaxWriteBytes: 1,
          txMaxDiskReadEntries: 1,
          txMaxDiskReadBytes: 1_000,
          txMaxWriteLedgerEntries: 1,
          txMaxWriteBytes: 1_000,
          feeDiskReadLedgerEntry: 1n,
          feeWriteLedgerEntry: 1n,
          feeDiskRead1Kb: 1n,
          sorobanStateTargetSizeBytes: 1n,
          rentFee1KbSorobanStateSizeLow: 1n,
          rentFee1KbSorobanStateSizeHigh: 1n,
          sorobanStateRentFeeGrowthFactor: 1,
        }),
      );
  return xdr.LedgerEntryData.configSetting(setting).toXdr('base64');
}

const EMPTY = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'), {
  fee: '100',
  networkPassphrase: passphrase,
})
  .addOperation(Operation.bumpSequence({ bumpTo: '1' }))
  .setTimeout(0)
  .build()
  .toXdr();

const nonceOf = (entry: xdr.SorobanAuthorizationEntry) => String(inspectAuthEntry(entry).nonce);

/** Whether the signature is of whoever it names, and for this call. */
function isSigned(entry: xdr.SorobanAuthorizationEntry): boolean {
  const { credentials } = entry;
  if (credentials.type !== 'sorobanCredentialsAddressV2') return false;
  const { address, signature, signatureExpirationLedger } = credentials.addressV2;
  const [half] = (scValToNative(signature) ?? []) as { signature: Uint8Array }[];
  const signed = hash(
    buildAuthorizationEntryPreimage(entry, signatureExpirationLedger, passphrase).toXdr(),
  );
  const owner = Keypair.fromPublicKey(Address.fromScAddress(address).toString());
  return half !== undefined && owner.verify(signed, half.signature);
}

/** What a protocol asks somebody to sign for a call: the call, and the payment that it makes. */
export function unsigned(
  owner: string,
  call: xdr.InvokeContractArgs,
  payments: readonly xdr.InvokeContractArgs[] = movesNothing(call) ? [] : [paymentOf(owner, call)],
): xdr.SorobanAuthorizationEntry {
  const tree = (
    args: xdr.InvokeContractArgs,
    subInvocations: xdr.SorobanAuthorizedInvocation[],
  ): xdr.SorobanAuthorizedInvocation =>
    new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(args),
      subInvocations,
    });
  return new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(
      new xdr.SorobanAddressCredentials({
        address: new Address(owner).toScAddress(),
        nonce: BigInt(Math.floor(Math.random() * 2 ** 50)),
        signatureExpirationLedger: 0,
        signature: xdr.ScVal.scvVoid(),
      }),
    ),
    rootInvocation: tree(
      call,
      payments.map((payment) => tree(payment, [])),
    ),
  });
}

/** Whether it pays with what is in the loan already. */
const movesNothing = ({ functionName }: xdr.InvokeContractArgs) =>
  ['repay_debt_with_collateral', 'submit_with_allowance'].includes(String(functionName));

/** Finds the asset and the amount in a repayment, whichever protocol it is for. */
function paymentOf(owner: string, call: xdr.InvokeContractArgs): xdr.InvokeContractArgs {
  const said = call.args.map((value): unknown => scValToNative(value)).flat(3);
  const asset = said
    .map((item) => {
      const { asset: xoxno, address: blend } = (item ?? {}) as { asset?: string; address?: string };
      return xoxno ?? blend;
    })
    .find((found) => found !== undefined);
  const units = said
    .map((item) => (typeof item === 'object' ? (item as { amount?: bigint } | null)?.amount : item))
    .findLast((found) => typeof found === 'bigint');
  const contract = Address.fromScAddress(call.contractAddress).toString();
  const isBlend = String(call.functionName) === 'submit';
  return transfer(asset ?? '', owner, units ?? 0n, isBlend ? contract : vaults.testnet);
}

export const transfer = (asset: string, from: string, units: bigint, to: string) =>
  new xdr.InvokeContractArgs({
    contractAddress: new Address(asset).toScAddress(),
    functionName: 'transfer',
    args: [encode.address(from), encode.address(to), encode.i128(units)],
  });

/** The call in the only operation of a transaction, and the authorizations that came with it. */
function openEnvelope(text: string) {
  const transaction = TransactionBuilder.fromXdr(text, passphrase) as Transaction;
  const [operation] = transaction.operations;
  if (operation?.type !== 'invokeHostFunction') return { transaction, call: null, auth: [] };
  if (operation.func.type !== 'hostFunctionTypeInvokeContract') throw new Error('not a call');
  return { transaction, call: operation.func.invokeContract, auth: operation.auth ?? [] };
}

/**
 * A server that stands in for testnet. It asks for the signature of whoever a call names first, as the
 * protocols do, and keeps account of what was used and sent.
 */
export function fakeTestnet() {
  const state = {
    ledger: 1_000,
    /** The most instructions that a transaction may take. */
    most: 1_000_000,
    /** Whether the server fails when asked for that. */
    hidesTheMost: false,
    accounts: new Set<string>(),
    used: new Set<string>(),
    sent: [] as { source: string; method: string }[],
    /** What the next simulation of a call with a signature fails with. */
    refusal: null as string | null,
    /** What the server says has to be signed, when it is not the call that it was asked about. */
    proposes: null as ContractCall | null,
    /** Whether friendbot answers before the server knows the account. */
    friendbotIsEarly: false,
    friendbotIsDown: false,
    /** How many of the next questions get no answer. */
    hiccups: 0,
    /** Whether the network refuses a transaction, or takes it and it fails. */
    fails: null as 'at once' | 'in a ledger' | 'the first time' | null,
  };
  const results = new Map<string, { envelope: string }>();
  const proposed = (asked: xdr.InvokeContractArgs) => {
    if (!state.proposes) return asked;
    const { contract, method, args = [] } = state.proposes;
    return new xdr.InvokeContractArgs({
      contractAddress: new Address(contract).toScAddress(),
      functionName: method,
      args: [...args],
    });
  };

  const answer: Record<string, (params: Record<string, string> & { keys?: string[] }) => unknown> =
    {
      getNetwork: () => ({ friendbotUrl: `${server.url.href}friendbot`, passphrase }),
      getLedgerEntries: ({ keys = [] }) => ({
        latestLedger: state.ledger,
        entries: keys.flatMap((key) => {
          const wanted = xdr.LedgerKey.fromXdr(key, 'base64');
          if (wanted.type === 'configSetting') {
            if (state.hidesTheMost) return [];
            return [
              {
                key,
                xdr: limitEntry(wanted.configSetting.configSettingId.name, state.most),
                lastModifiedLedgerSeq: 1,
              },
            ];
          }
          if (wanted.type !== 'account') return [];
          const address = StrKey.encodeEd25519PublicKey(
            Buffer.from(wanted.account.accountId.toXdr()).subarray(4),
          );
          return state.accounts.has(address)
            ? [{ key, xdr: accountEntry(address), lastModifiedLedgerSeq: 1 }]
            : [];
        }),
      }),
      simulateTransaction: ({ transaction = '' }) => {
        const { call, auth } = openEnvelope(transaction);
        if (!call) throw new Error('nothing to simulate');
        const base = { id: '1', latestLedger: state.ledger };
        const [given] = auth;
        if (given) {
          const nonce = nonceOf(given);
          if (state.refusal !== null) return { ...base, error: state.refusal };
          if (state.used.has(nonce)) {
            return { ...base, error: 'HostError: Error(Auth, ExistingValue)\nmore' };
          }
          if (!isSigned(given)) {
            return { ...base, error: 'HostError: Error(Auth, InvalidAction)\nmore' };
          }
        }
        const [person] = call.args;
        const owner = person ? String(scValToNative(person)) : '';
        return {
          ...base,
          minResourceFee: '100',
          transactionData: new SorobanDataBuilder()
            .setResources(1_000, 100, 10)
            .setResourceFee(100)
            .build()
            .toXdr('base64'),
          results: [
            {
              xdr: xdr.ScVal.scvVoid().toXdr('base64'),
              auth: given ? [] : [unsigned(owner, proposed(call)).toXdr('base64')],
            },
          ],
        };
      },
      sendTransaction: ({ transaction = '' }) => {
        const { transaction: opened, call, auth } = openEnvelope(transaction);
        const id = Buffer.from(opened.hash()).toString('hex');
        if (state.fails === 'at once')
          return { status: 'ERROR', hash: id, latestLedger: state.ledger };
        if (!state.fails) for (const entry of auth) state.used.add(nonceOf(entry));
        state.sent.push({ source: opened.source, method: call ? String(call.functionName) : '' });
        results.set(id, { envelope: transaction });
        return { status: 'PENDING', hash: id, latestLedger: state.ledger };
      },
      getTransaction: ({ hash: id = '' }) => {
        const found = results.get(id);
        if (!found) return { status: 'NOT_FOUND', latestLedger: state.ledger };
        const status = state.fails ? 'FAILED' : 'SUCCESS';
        if (state.fails === 'the first time') state.fails = null;
        return {
          status,
          ledger: ++state.ledger,
          latestLedger: state.ledger,
          envelopeXdr: found.envelope,
          resultXdr: RESULT,
          resultMetaXdr: META,
        };
      },
    };

  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const { pathname, searchParams } = new URL(request.url);
      if (pathname === '/friendbot') {
        if (state.friendbotIsDown) return new Response('no', { status: 500 });
        state.accounts.add(searchParams.get('addr') ?? '');
        if (state.friendbotIsEarly) return Response.json({ hash: 'f'.repeat(64) });
        const id = 'a'.repeat(64);
        results.set(id, { envelope: EMPTY });
        return Response.json({ hash: id });
      }
      const { id, method, params } = (await request.json()) as {
        id: number;
        method: string;
        params: Record<string, string>;
      };
      if (state.hiccups > 0) {
        state.hiccups--;
        return Response.json({ jsonrpc: '2.0', id, error: { code: -32603, message: 'try later' } });
      }
      return Response.json({ jsonrpc: '2.0', id, result: answer[method]?.(params) });
    },
  });
  return Object.assign(state, { url: server.url.href, stop: () => server.stop(true) });
}
