import { pools } from '@akkuea/safer-blend';
import { formatWad, parseWad } from '@akkuea/safer-core';
import { encode, type ContractCall } from '@akkuea/safer-soroban';
import { controllers, marketId } from '@akkuea/safer-xoxno';
import { Address, inspectAuthEntry, scValToNative, StrKey, xdr } from '@stellar/stellar-sdk';
import { BLEND_REQUEST, type LoanId } from './payment.ts';

/**
 * A repayment that a borrower signed in advance. It waits, and anyone who has it can send it, once and
 * before it expires. The signature covers one call to the protocol's own contract, so whoever sends
 * it can only pay that debt, with that amount, from the borrower's own wallet.
 */
export interface SafetyNet {
  /** Send it when health falls below this, as a wad. A wish for whoever watches: nothing signs it. */
  readonly limit: bigint;
  /** The signed authorization, as Stellar encodes it, in base64. */
  readonly entry: string;
}

/** What a safety net can do, read from what was signed and not from what somebody says about it. */
export interface NetTerms {
  readonly loan: LoanId;
  readonly owner: string;
  readonly market: string;
  readonly asset: string;
  readonly units: bigint;
  /** The first ledger in which it is no longer valid. */
  readonly expires: number;
  readonly signed: boolean;
  /** The call that it authorizes. */
  readonly call: ContractCall;
}

export class NetError extends Error {
  override readonly name = 'NetError';
}

const refuse = (reason: string): never => {
  throw new NetError(`this is not a safety net: ${reason}`);
};

const MARK = 'safer-net-1';

/** One line of text, to keep or to hand to whoever will watch the loan. */
export const netToText = ({ limit, entry }: SafetyNet): string =>
  [MARK, formatWad(limit, 4).replace('.', '_'), entry.replace(/\+/g, '-').replace(/\//g, '_')].join(
    '.',
  );

export function netFromText(text: string): SafetyNet {
  const [mark, limit = '', entry = '', ...rest] = text.trim().split('.');
  if (mark !== MARK || rest.length > 0 || !/^\d{1,3}_\d{1,4}$/.test(limit)) {
    refuse('its text is damaged or incomplete');
  }
  const net = {
    limit: parseWad(limit.replace('_', '.')),
    entry: entry.replace(/-/g, '+').replace(/_/g, '/'),
  };
  termsOf(net.entry);
  return net;
}

/**
 * Reads what an authorization allows, and refuses anything other than one repayment to a contract that
 * we know. So neither who watches nor who signs has to trust whoever wrote it.
 */
export function termsOf(entry: string): NetTerms {
  const { address, invocation, signatureExpirationLedger, signed } = inspect(entry);
  if (address === null || !StrKey.isValidEd25519PublicKey(address)) refuse('it is nobody’s');
  const owner = address ?? '';

  const call = callOf(invocation) ?? refuse('it does not call a contract');
  const { contract, method, args } = call;
  const said = args.map((value): unknown => scValToNative(value));

  const paid = ((): Pick<NetTerms, 'loan' | 'market' | 'asset' | 'units'> => {
    if (contract === controllers.testnet && method === 'repay') return readXoxno(said, owner);
    if ((pools.testnet as readonly string[]).includes(contract) && method === 'submit') {
      return readBlend(contract, said, owner);
    }
    return refuse('it calls a contract that we do not know');
  })();

  const [transfer, ...others] = invocation.subInvocations;
  const moved = transfer ? callOf(transfer) : null;
  if (!transfer || !moved || others.length > 0 || transfer.subInvocations.length > 0) {
    return refuse('it moves more than one payment');
  }
  const [from, , amount] = moved.args.map((value): unknown => scValToNative(value));
  if (
    moved.contract !== paid.asset ||
    moved.method !== 'transfer' ||
    from !== owner ||
    amount !== paid.units
  ) {
    return refuse('it moves something other than the repayment');
  }
  return { ...paid, owner, expires: signatureExpirationLedger ?? 0, signed, call };
}

/** The contract of XLM on testnet. */
export const LUMENS = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';

/** A payment of nothing from somebody to themselves. */
export const nothingFor = (owner: string): xdr.InvokeContractArgs =>
  new xdr.InvokeContractArgs({
    contractAddress: new Address(LUMENS).toScAddress(),
    functionName: 'transfer',
    args: [encode.address(owner), encode.address(owner), encode.i128(0n)],
  });

/** Whether an authorization does nothing but use up its number, which is how a net is cancelled. */
export function isCancel(entry: string): boolean {
  const { address, invocation } = inspect(entry);
  const made = invocation.function;
  return (
    address !== null &&
    made.type === 'sorobanAuthorizedFunctionTypeContractFn' &&
    invocation.subInvocations.length === 0 &&
    made.contractFn.toXdr('base64') === nothingFor(address).toXdr('base64')
  );
}

function inspect(entry: string) {
  try {
    return inspectAuthEntry(xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64'));
  } catch {
    return refuse('it cannot be read');
  }
}

function callOf(
  invocation: xdr.SorobanAuthorizedInvocation,
): (ContractCall & { readonly args: readonly xdr.ScVal[] }) | null {
  const made = invocation.function;
  if (made.type !== 'sorobanAuthorizedFunctionTypeContractFn') return null;
  const { contractAddress, functionName, args } = made.contractFn;
  return {
    contract: Address.fromScAddress(contractAddress).toString(),
    method: String(functionName),
    args,
  };
}

function readXoxno([caller, account, payments, ...rest]: unknown[], owner: string) {
  const [payment, ...others] = Array.isArray(payments) ? (payments as unknown[]) : [];
  const [key, units] = Array.isArray(payment) ? (payment as unknown[]) : [];
  const { hub_id: hub, asset } = (key ?? {}) as { hub_id?: unknown; asset?: unknown };
  if (
    caller !== owner ||
    typeof account !== 'bigint' ||
    typeof hub !== 'number' ||
    typeof asset !== 'string' ||
    typeof units !== 'bigint' ||
    others.length + rest.length > 0
  ) {
    return refuse('it is not one repayment on XOXNO');
  }
  return {
    loan: { protocol: 'xoxno', account: account.toString() },
    market: marketId({ hub_id: hub, asset }),
    asset,
    units,
  } as const;
}

function readBlend(pool: string, [from, spender, to, requests, ...rest]: unknown[], owner: string) {
  const [request, ...others] = Array.isArray(requests) ? (requests as unknown[]) : [];
  const { address, amount, request_type } = (request ?? {}) as Record<string, unknown>;
  if (
    from !== owner ||
    spender !== owner ||
    to !== owner ||
    request_type !== BLEND_REQUEST.repay ||
    typeof address !== 'string' ||
    typeof amount !== 'bigint' ||
    others.length + rest.length > 0
  ) {
    return refuse('it is not one repayment on Blend');
  }
  return {
    loan: { protocol: 'blend', pool },
    market: address,
    asset: address,
    units: amount,
  } as const;
}
