import { mulDiv, total } from '@akkuea/safer-core';
import { ContractError, encode, type View } from '@akkuea/safer-soroban';
import { toLendingAccount } from './account.ts';
import type { BlendState, Reserve } from './state.ts';

/**
 * Blend does not publish a health factor, but it enforces one: after a borrow or a withdrawal the
 * pool requires at least 1.0000100. So the largest amount it lets out reveals the health factor
 * that it computed. This module predicts that amount from our own arithmetic, then asks the pool
 * about it and about one unit more. Both questions are simulations. Nothing is signed or submitted.
 */
const MINIMUM_HEALTH = 1_0000100n;
const SEVEN_DECIMALS = 10n ** 7n;
const RATE = 10n ** 12n;

/** `PoolError` codes from pool/src/errors.rs. */
const INVALID_HEALTH = 1205;
const POOL_ERRORS = { from: 1200, to: 1299 };
/** The pool looks at these only after health has passed. */
const AFTER_HEALTH = [1224];

export type Answer =
  /** The pool checked the health of the result and accepted it. */
  | 'healthy'
  /** The pool refused because of health. */
  | 'unhealthy'
  /** The pool stopped at another rule before it looked at health. */
  | { readonly stoppedBy: number | null };

/** A way to take tokens out of the pool. */
export interface Way {
  readonly action: 'borrow' | 'withdraw';
  /** The reserve to take from. */
  readonly index: number;
}

export interface LimitCheck extends Way {
  readonly asset: string;
  /** The most that can be taken while the position stays healthy, in the token's smallest unit. */
  readonly limit: bigint;
  readonly atLimit: Answer;
  readonly pastLimit: Answer;
}

const REQUEST = { withdraw: 3, borrow: 4 };

/** The position after taking `amount` out, rounding shares as the pool does. */
export function take(state: BlendState, { action, index }: Way, amount: bigint): BlendState {
  const reserve = reserveOf(state, index);
  if (action === 'borrow') {
    const minted = mulDiv(amount, RATE, reserve.debtRate, 'up');
    return { ...state, debt: withShares(state.debt, index, minted) };
  }
  const burnt = mulDiv(amount, RATE, reserve.supplyRate, 'up');
  return { ...state, collateral: withShares(state.collateral, index, -burnt) };
}

const withShares = (balances: ReadonlyMap<number, bigint>, index: number, change: bigint) =>
  new Map(balances).set(index, (balances.get(index) ?? 0n) + change);

function reserveOf(state: BlendState, index: number): Reserve {
  const reserve = state.reserves.get(index);
  if (!reserve) throw new RangeError(`no state for reserve ${index}`);
  return reserve;
}

/** Would the pool find this position healthy, going by our arithmetic? */
export function isHealthy(state: BlendState): boolean {
  const { position } = toLendingAccount(state);
  // The pool keeps health in the oracle's decimals.
  const scale = 10n ** BigInt(state.priceDecimals);
  const weightedDebt = total(position.debt, 'weighted');
  if (weightedDebt === 0n) return true;
  const health = mulDiv(total(position.collateral, 'weighted'), scale, weightedDebt, 'down');
  return health >= mulDiv(scale, MINIMUM_HEALTH, SEVEN_DECIMALS, 'down');
}

/** The most that can be taken in this way. `null` when nothing can, or when health sets no limit. */
export function limitOf(state: BlendState, way: Way): bigint | null {
  const staysHealthy = (amount: bigint) => isHealthy(take(state, way, amount));
  if (!staysHealthy(1n)) return null;

  let safe = 1n;
  let unsafe = 2n;
  if (way.action === 'withdraw') {
    const { supplyRate } = reserveOf(state, way.index);
    unsafe = mulDiv(state.collateral.get(way.index) ?? 0n, supplyRate, RATE, 'down');
    if (staysHealthy(unsafe)) return null;
  } else {
    while (staysHealthy(unsafe)) [safe, unsafe] = [unsafe, unsafe * 2n];
  }
  while (unsafe - safe > 1n) {
    const middle = (safe + unsafe) / 2n;
    if (staysHealthy(middle)) safe = middle;
    else unsafe = middle;
  }
  return safe;
}

/**
 * Asks the pool about our limits until it answers about health: first borrowing more of what the
 * user owes, then withdrawing collateral. `null` when no limit exists to ask about.
 */
export async function checkLimit(
  view: View,
  pool: string,
  user: string,
  state: BlendState,
): Promise<LimitCheck | null> {
  const ways: Way[] = [
    ...[...state.debt.keys()].map((index) => ({ action: 'borrow', index }) as const),
    ...[...state.collateral.keys()].map((index) => ({ action: 'withdraw', index }) as const),
  ];
  let inconclusive: LimitCheck | null = null;
  for (const way of ways) {
    const limit = limitOf(state, way);
    if (limit === null) continue;
    const { asset } = reserveOf(state, way.index);
    const ask = (amount: bigint) => askPool(view, pool, user, way.action, asset, amount);
    const [atLimit, pastLimit] = await Promise.all([ask(limit), ask(limit + 1n)]);
    const check = { ...way, asset, limit, atLimit, pastLimit };
    if (typeof atLimit === 'string' && typeof pastLimit === 'string') return check;
    inconclusive ??= check;
  }
  return inconclusive;
}

async function askPool(
  view: View,
  pool: string,
  user: string,
  action: Way['action'],
  asset: string,
  amount: bigint,
): Promise<Answer> {
  const who = encode.address(user);
  const request = encode.struct({
    address: encode.address(asset),
    amount: encode.i128(amount),
    request_type: encode.u32(REQUEST[action]),
  });
  try {
    await view(
      { contract: pool, method: 'submit', args: [who, who, who, encode.vec([request])] },
      () => null,
    );
    return 'healthy';
  } catch (error) {
    if (!(error instanceof ContractError)) throw error;
    const { code } = error;
    if (code === INVALID_HEALTH) return 'unhealthy';
    if (code === null) return { stoppedBy: null };
    // Paying out comes after the health check, so a refusal by the token means health passed.
    const byThePool = code >= POOL_ERRORS.from && code <= POOL_ERRORS.to;
    return byThePool && !AFTER_HEALTH.includes(code) ? { stoppedBy: code } : 'healthy';
  }
}
