import { pools } from '@akkuea/safer-blend';
import { formatWad, parseWad } from '@akkuea/safer-core';
import { encode, type ContractCall } from '@akkuea/safer-soroban';
import { controllers, marketId, vaults } from '@akkuea/safer-xoxno';
import { Address, inspectAuthEntry, scValToNative, StrKey, xdr } from '@stellar/stellar-sdk';
import { BLEND_REQUEST, type LoanId } from './payment.ts';

/**
 * A repayment that a borrower signed in advance. It waits, and anyone who has it can send it, once and
 * before it expires. The signature covers one call to the protocol's own contract, so whoever sends
 * it can only pay that debt, with that amount, from the borrower's own wallet or from the loan's own collateral.
 */
export interface SafetyNet extends SignedPayment {
  /** Send it when health falls below this, as a wad. A wish for whoever watches: nothing signs it. */
  readonly limit: bigint;
  /**
   * Smaller amounts for the same debt, the largest first, for when the wallet holds less by then. They
   * carry the same number too, so whichever goes first is the only one.
   */
  readonly smaller?: readonly SignedPayment[];
}

/** One amount that a borrower agreed to pay. */
export interface SignedPayment {
  /** The signed authorization, as Stellar encodes it, in base64. */
  readonly entry: string;
  /**
   * The same repayment for when a liquidation on Blend has already begun, which it also calls off. Blend
   * takes only this one then, and only the other one before. Both carry one number, and Stellar takes
   * each number once, so at most one of them ever pays.
   */
  readonly auction?: string;
}

/** What a safety net can do, read from what was signed and not from what somebody says about it. */
export interface NetTerms {
  readonly loan: LoanId;
  readonly owner: string;
  readonly market: string;
  readonly asset: string;
  readonly units: bigint;
  /** What pays: the owner's wallet, or collateral of the same asset that is in the loan. */
  readonly from: 'wallet' | 'loan';
  /** The last ledger in which it is valid. */
  readonly expires: number;
  readonly signed: boolean;
  /** Whether it also calls off a liquidation that has begun, and works only then. */
  readonly stopsAuction: boolean;
  /** What Stellar takes once. */
  readonly number: string;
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
/** How many amounts a net can have. More would only make its text longer. */
export const MOST_AMOUNTS = 4;

/** Every amount in a net, the largest first. */
export const paymentsOf = (net: Omit<SafetyNet, 'limit'>): readonly SignedPayment[] => [
  net,
  ...(net.smaller ?? []),
];

/** One line of text, to keep or to hand to whoever will watch the loan. */
export const netToText = (net: SafetyNet): string =>
  [
    MARK,
    formatWad(net.limit, 4).replace('.', '_'),
    ...paymentsOf(net)
      .flatMap(({ entry, auction }) => (auction === undefined ? [entry] : [entry, auction]))
      .map((part) => part.replace(/\+/g, '-').replace(/\//g, '_')),
  ].join('.');

export function netFromText(text: string): SafetyNet {
  const [mark, limit = '', ...parts] = text.trim().split('.');
  if (mark !== MARK || !/^\d{1,3}_\d{1,4}$/.test(limit)) {
    refuse('its text is damaged or incomplete');
  }
  return makeNet(
    parseWad(limit.replace('_', '.')),
    parts.map((part) => part.replace(/-/g, '+').replace(/_/g, '/')),
  );
}

/**
 * Puts signed authorizations together: each amount, the largest first, and after it the one for once a
 * liquidation has begun, if there is one. Refuses them unless they are one repayment, that can be made once.
 */
export function makeNet(limit: bigint, entries: readonly string[]): SafetyNet {
  const payments: { entry: string; auction?: string }[] = [];
  for (const entry of entries) {
    const last = payments.at(-1);
    if (last?.auction === undefined && last && termsOf(entry).stopsAuction) last.auction = entry;
    else payments.push({ entry });
  }
  const [first, ...smaller] = payments;
  if (!first) return refuse('its text is damaged or incomplete');
  const net = { limit, ...first, ...(smaller.length > 0 && { smaller }) };
  checkNet(net);
  return net;
}

/** Refuses authorizations that are not for the same debt, or of which more than one could be used. */
export function checkNet(net: Omit<SafetyNet, 'limit'>): NetTerms {
  const payments = paymentsOf(net);
  if (payments.length > MOST_AMOUNTS) refuse('it has too many amounts');
  const terms = termsOf(net.entry);
  const isSame = (other: NetTerms) =>
    (['number', 'owner', 'market', 'expires', 'from'] as const).every(
      (part) => terms[part] === other[part],
    ) &&
    // On XOXNO the contract is the same for everybody, and the account says which loan it is.
    JSON.stringify(terms.loan) === JSON.stringify(other.loan);

  let above: bigint | null = null;
  for (const { entry, auction } of payments) {
    const plain = termsOf(entry);
    if (plain.stopsAuction) refuse('it only works during a liquidation');
    if (!isSame(plain)) refuse('its amounts are not for the same debt');
    if (above !== null && plain.units >= above) refuse('its amounts are out of order');
    above = plain.units;
    if (auction === undefined) continue;
    const other = termsOf(auction);
    if (!other.stopsAuction || !isSame(other) || other.units !== plain.units) {
      refuse('its two halves are not the same repayment');
    }
  }
  return terms;
}

/**
 * Reads what an authorization allows, and refuses anything other than one repayment to a contract that
 * we know. So neither who watches nor who signs has to trust whoever wrote it.
 */
export function termsOf(entry: string): NetTerms {
  const { address, invocation, signatureExpirationLedger, signed, nonce } = inspect(entry);
  if (address === null || !StrKey.isValidEd25519PublicKey(address)) refuse('it is nobody’s');
  const owner = address ?? '';

  const call = callOf(invocation) ?? refuse('it does not call a contract');
  const { contract, method, args } = call;
  const said = args.map((value): unknown => scValToNative(value));

  const paid = ((): Paid => {
    if (contract === controllers.testnet) {
      if (method === 'repay') return readXoxno(said, owner);
      if (method === 'repay_debt_with_collateral') return readXoxnoOffset(said, owner);
    }
    if ((pools.testnet as readonly string[]).includes(contract)) {
      if (method === 'submit') return readBlend(contract, said, owner);
      if (method === 'submit_with_allowance') return readBlend(contract, said, owner, 'loan');
    }
    return refuse('it calls a contract that we do not know');
  })();

  const expires = signatureExpirationLedger ?? 0;
  const terms = { ...paid, owner, expires, signed, number: String(nonce), call };
  const [transfer, ...others] = invocation.subInvocations;
  // What is in the loan already moves nothing. A signature that allows a payment as well is for something else.
  if (paid.from === 'loan') {
    return transfer ? refuse('it takes something from the wallet too') : terms;
  }
  const moved = transfer ? callOf(transfer) : null;
  if (!transfer || !moved || others.length > 0 || transfer.subInvocations.length > 0) {
    return refuse('it moves more than one payment');
  }
  const [from, to, amount] = moved.args.map((value): unknown => scValToNative(value));
  if (
    moved.contract !== paid.asset ||
    moved.method !== 'transfer' ||
    from !== owner ||
    to !== (paid.loan.protocol === 'blend' ? paid.loan.pool : vaults.testnet) ||
    amount !== paid.units
  ) {
    return refuse('it moves something other than the repayment');
  }
  return terms;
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

type Paid = Pick<NetTerms, 'loan' | 'market' | 'asset' | 'units' | 'stopsAuction' | 'from'>;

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
    stopsAuction: false,
    from: 'wallet',
  } as const;
}

/** The same asset goes out as collateral and comes in as a repayment, with no exchange in between. */
function readXoxnoOffset(
  [caller, account, held, units, owed, exchange, last, ...rest]: unknown[],
  owner: string,
): Paid {
  const { hub_id: hub, asset } = (held ?? {}) as { hub_id?: unknown; asset?: unknown };
  const { hub_id: toHub, asset: toAsset } = (owed ?? {}) as Record<string, unknown>;
  if (
    caller !== owner ||
    typeof account !== 'bigint' ||
    typeof hub !== 'number' ||
    typeof asset !== 'string' ||
    typeof units !== 'bigint' ||
    hub !== toHub ||
    asset !== toAsset ||
    !(exchange instanceof Uint8Array && exchange.length === 0) ||
    last !== false ||
    rest.length > 0
  ) {
    return refuse('it is not one repayment from the collateral of the same asset on XOXNO');
  }
  return {
    loan: { protocol: 'xoxno', account: account.toString() },
    market: marketId({ hub_id: hub, asset }),
    asset,
    units,
    stopsAuction: false,
    from: 'loan',
  };
}

function readBlend(
  pool: string,
  [from, spender, to, requests, ...rest]: unknown[],
  owner: string,
  source: NetTerms['from'] = 'wallet',
): Paid {
  const [request, ...after] = Array.isArray(requests) ? (requests as unknown[]) : [];
  const taken = source === 'loan' ? after.shift() : undefined;
  const [second, ...others] = after;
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
  if (source === 'loan') {
    const same = (taken ?? {}) as Record<string, unknown>;
    if (
      same['request_type'] !== BLEND_REQUEST.take ||
      same['address'] !== address ||
      same['amount'] !== amount
    ) {
      return refuse('it does not take out as collateral exactly what it repays');
    }
  }
  if (second !== undefined) {
    const more = second as Record<string, unknown>;
    // Blend reads only what kind of request this is. The rest is always the same, to leave no doubt.
    if (
      more['request_type'] !== BLEND_REQUEST.stopAuction ||
      more['address'] !== address ||
      more['amount'] !== 0n
    ) {
      return refuse('it does something after the repayment');
    }
  }
  return {
    loan: { protocol: 'blend', pool },
    market: address,
    asset: address,
    units: amount,
    stopsAuction: second !== undefined,
    from: source,
  };
}
