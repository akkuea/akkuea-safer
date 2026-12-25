import {
  createPosition,
  mulDiv,
  rescale,
  type LendingAccount,
  type Leg,
  type Rounding,
} from '@akkuea/safer-core';
import type { LedgerInfo, View } from '@akkuea/safer-soroban';
import { readBlendPool, readBlendState, type BlendState, type Reserve } from './state.ts';

const RATE = 10n ** 12n;
const FACTOR = 10n ** 7n;

export interface BlendAccountId {
  /** A Blend v2 pool. */
  readonly pool: string;
  readonly user: string;
}

/**
 * Reads what a user holds as collateral and owes in one pool. Supply that is not enabled as
 * collateral does not count toward health, so it is left out.
 *
 * Blend publishes no health factor, so `reportedHealth` is absent.
 */
export async function readBlendAccount(
  view: View,
  ledger: LedgerInfo,
  { pool, user }: BlendAccountId,
): Promise<LendingAccount> {
  return toLendingAccount(
    await readBlendState(view, ledger, await readBlendPool(view, pool), user),
  );
}

/**
 * Values a position as the pool does before it accepts a borrow. The steps, their order and the
 * rounding of each one follow `calculate_from_positions` in blend-contracts-v2,
 * pool/src/pool/health_factor.rs.
 */
export function toLendingAccount(state: BlendState): LendingAccount {
  const collateral = toLegs(state, state.collateral, 'down', (reserve, shares) => {
    const amount = mulDiv(shares, reserve.supplyRate, RATE, 'down');
    return { amount, counted: mulDiv(amount, reserve.collateralFactor, FACTOR, 'down') };
  });
  const debt = toLegs(state, state.debt, 'up', (reserve, shares) => {
    const amount = mulDiv(shares, reserve.debtRate, RATE, 'up');
    return { amount, counted: mulDiv(amount, FACTOR, reserve.liabilityFactor, 'up') };
  });
  return {
    position: createPosition({ collateral, debt }),
    prices: [...state.reserves.values()].map(({ asset, price, priceObservedAt }) => ({
      asset,
      usd: rescale(price, state.priceDecimals, 18, 'down'),
      observedAt: priceObservedAt,
    })),
  };
}

function toLegs(
  { reserves, priceDecimals }: BlendState,
  balances: ReadonlyMap<number, bigint>,
  rounding: Rounding,
  convert: (reserve: Reserve, shares: bigint) => { amount: bigint; counted: bigint },
): Leg[] {
  return [...balances].map(([index, shares]) => {
    const reserve = reserves.get(index);
    if (!reserve) throw new RangeError(`no state for reserve ${index}`);
    const { asset, decimals, price } = reserve;
    const { amount, counted } = convert(reserve, shares);
    const usd = (tokens: bigint) =>
      rescale(
        mulDiv(price, tokens, 10n ** BigInt(decimals), rounding),
        priceDecimals,
        18,
        rounding,
      );
    return {
      market: asset,
      asset,
      amount: rescale(amount, decimals, 18, rounding),
      value: usd(amount),
      weighted: usd(counted),
    };
  });
}
