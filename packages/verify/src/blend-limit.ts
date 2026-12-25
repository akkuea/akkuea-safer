import { toLendingAccount, type BlendAccountId, type BlendState } from '@akkuea/safer-blend';
import { mulDiv, total } from '@akkuea/safer-core';
import { ContractError, encode, type View } from '@akkuea/safer-soroban';

/**
 * Blend does not publish a health factor, but it enforces one: after a borrow the pool requires at
 * least 1.0000100. So the largest borrow it accepts reveals the health factor it computed. This
 * module predicts that amount from our own arithmetic, then asks the pool about it and about one
 * unit more. Both questions are simulations. Nothing is signed or submitted.
 */
const MINIMUM_HEALTH = 1_0000100n;
const SEVEN_DECIMALS = 10n ** 7n;
const RATE = 10n ** 12n;

/** `PoolError` codes from pool/src/errors.rs. */
const INVALID_HEALTH = 1205;
const POOL_ERRORS = { from: 1200, to: 1299 };

const BORROW_REQUEST = 4;

export type Answer =
  /** The pool checked the health of the result and accepted it. */
  | 'healthy'
  /** The pool refused because of health. */
  | 'unhealthy'
  /** The pool stopped at another rule before it looked at health. */
  | { readonly stoppedBy: number | null };

export interface LimitCheck {
  readonly asset: string;
  /** The largest further borrow that keeps the position healthy, in the token's smallest unit. */
  readonly limit: bigint;
  readonly atLimit: Answer;
  readonly pastLimit: Answer;
}

/** Would the pool accept a further borrow of `amount`, going by our arithmetic? */
export function staysHealthy(state: BlendState, index: number, amount: bigint): boolean {
  const reserve = state.reserves.get(index);
  if (!reserve) throw new RangeError(`no state for reserve ${index}`);
  const minted = mulDiv(amount, RATE, reserve.debtRate, 'up');
  const debt = new Map(state.debt).set(index, (state.debt.get(index) ?? 0n) + minted);
  const { position } = toLendingAccount({ ...state, debt });

  // The pool keeps health in the oracle's decimals.
  const scale = 10n ** BigInt(state.priceDecimals);
  const weightedDebt = total(position.debt, 'weighted');
  if (weightedDebt === 0n) return true;
  const health = mulDiv(total(position.collateral, 'weighted'), scale, weightedDebt, 'down');
  return health >= mulDiv(scale, MINIMUM_HEALTH, SEVEN_DECIMALS, 'down');
}

/** The largest amount for which {@link staysHealthy} holds, or `null` when none does. */
export function borrowLimit(state: BlendState, index: number): bigint | null {
  if (!staysHealthy(state, index, 0n)) return null;
  let safe = 0n;
  let unsafe = 1n;
  while (staysHealthy(state, index, unsafe)) [safe, unsafe] = [unsafe, unsafe * 2n];
  while (unsafe - safe > 1n) {
    const middle = (safe + unsafe) / 2n;
    if (staysHealthy(state, index, middle)) safe = middle;
    else unsafe = middle;
  }
  return safe;
}

/** Asks the pool about the limit of the first asset that the user owes. */
export async function checkLimit(
  view: View,
  { pool, user }: BlendAccountId,
  state: BlendState,
): Promise<LimitCheck | null> {
  const [index = -1] = state.debt.keys();
  const asset = state.reserves.get(index)?.asset;
  if (asset === undefined) return null;
  const limit = borrowLimit(state, index);
  if (limit === null || limit === 0n) return null;

  const ask = async (amount: bigint): Promise<Answer> => {
    const who = encode.address(user);
    const request = encode.struct({
      address: encode.address(asset),
      amount: encode.i128(amount),
      request_type: encode.u32(BORROW_REQUEST),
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
      // Paying out comes after the health check, so a refusal by the token means health passed.
      const byThePool = code === null || (code >= POOL_ERRORS.from && code <= POOL_ERRORS.to);
      return byThePool ? { stoppedBy: code } : 'healthy';
    }
  };
  const [atLimit, pastLimit] = await Promise.all([ask(limit), ask(limit + 1n)]);
  return { asset, limit, atLimit, pastLimit };
}
