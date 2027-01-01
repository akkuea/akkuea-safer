import {
  mulDiv,
  PriceUnavailableError,
  rescale,
  type Holdings,
  type Rounding,
} from '@akkuea/safer-core';
import { decode, encode, type LedgerInfo, type View } from '@akkuea/safer-soroban';

const { address, i128, map, option, struct, u32, u64, vec } = decode;

const poolConfig = struct({ oracle: address, status: u32, bstop_rate: u32 });
const shares = map(u32, i128);
const userPositions = struct({ collateral: shares, liabilities: shares });
const reserveInfo = struct({
  config: struct({ decimals: u32, c_factor: u32, l_factor: u32 }),
  data: struct({ b_rate: i128, d_rate: i128 }),
});
const oracleQuote = option(struct({ price: i128, timestamp: u64 }));

/** Interest rates have 12 decimals. */
const RATE = 10n ** 12n;

/** The pool refuses a price older than this, in seconds. */
const MAX_PRICE_AGE = 24 * 60 * 60;

/** What a pool says about itself. Only new reserves, and a pause or its end, ever change it. */
export interface BlendPool {
  readonly pool: string;
  readonly oracle: string;
  readonly priceDecimals: number;
  /** The asset of each reserve, by index. */
  readonly assets: readonly string[];
  /** Whether the pool lets anyone borrow, or add collateral, now. Repaying always works. */
  readonly borrowing: boolean;
  readonly supplying: boolean;
  /** The share of all interest that goes to those who insure the pool, with 7 decimals. */
  readonly backstopShare: bigint;
}

/** How a reserve converts and counts shares, in the pool's own units. */
export interface ReserveTerms {
  readonly asset: string;
  readonly decimals: number;
  /** Shares of value that count as collateral and as debt, with 7 decimals. */
  readonly collateralFactor: bigint;
  readonly liabilityFactor: bigint;
  /** Tokens for one share of supply and one share of debt, with 12 decimals. */
  readonly supplyRate: bigint;
  readonly debtRate: bigint;
}

/** A reserve that the user holds or owes, with its price. */
export interface Reserve extends ReserveTerms {
  /** In the oracle's decimals. */
  readonly price: bigint;
  /** In Unix seconds. */
  readonly priceObservedAt: number;
}

/** What the pool knows about a user. Balances are shares, keyed by the reserve's index. */
export interface BlendState {
  readonly collateral: ReadonlyMap<number, bigint>;
  readonly debt: ReadonlyMap<number, bigint>;
  readonly reserves: ReadonlyMap<number, Reserve>;
  readonly priceDecimals: number;
}

/** A user's balances in a pool. Someone the pool does not know has none. */
export type BlendBalances = Pick<BlendState, 'collateral' | 'debt'>;

export async function readBlendPool(view: View, pool: string): Promise<BlendPool> {
  const [{ oracle, status, bstop_rate }, assets] = await Promise.all([
    view({ contract: pool, method: 'get_config' }, poolConfig),
    view({ contract: pool, method: 'get_reserve_list' }, vec(address)),
  ]);
  const priceDecimals = await view({ contract: oracle, method: 'decimals' }, u32);
  // `require_action_allowed` in pool/src/pool/pool.rs: above 1 nobody borrows, above 3 nobody supplies.
  return {
    pool,
    oracle,
    priceDecimals,
    assets,
    borrowing: status <= 1,
    supplying: status <= 3,
    backstopShare: BigInt(bstop_rate),
  };
}

export async function readBlendBalances(
  view: View,
  pool: string,
  user: string,
): Promise<BlendBalances> {
  const { collateral, liabilities } = await view(
    { contract: pool, method: 'get_positions', args: [encode.address(user)] },
    userPositions,
  );
  return { collateral: new Map(collateral), debt: new Map(liabilities) };
}

async function readTerms(view: View, pool: BlendPool, index: number): Promise<ReserveTerms> {
  const asset = assetOf(pool, index);
  const { config, data } = await view(
    { contract: pool.pool, method: 'get_reserve', args: [encode.address(asset)] },
    reserveInfo,
  );
  return {
    asset,
    decimals: config.decimals,
    collateralFactor: BigInt(config.c_factor),
    liabilityFactor: BigInt(config.l_factor),
    supplyRate: data.b_rate,
    debtRate: data.d_rate,
  };
}

function assetOf({ pool, assets }: BlendPool, index: number): string {
  const asset = assets[index];
  if (asset === undefined) throw new RangeError(`pool ${pool} has no reserve ${index}`);
  return asset;
}

/** Shares to tokens, as the pool rounds them: its way for collateral and debt. */
export const toTokens = (shares: bigint, rate: bigint, rounding: Rounding) =>
  mulDiv(shares, rate, RATE, rounding);

/** Throws {@link PriceUnavailableError} when the pool would refuse the reserve's price. */
export async function readBlendReserve(
  view: View,
  ledger: LedgerInfo,
  pool: BlendPool,
  index: number,
): Promise<Reserve> {
  const asset = assetOf(pool, index);
  const quoted = encode.variant('Stellar', encode.address(asset));
  const [terms, quote] = await Promise.all([
    readTerms(view, pool, index),
    view({ contract: pool.oracle, method: 'lastprice', args: [quoted] }, oracleQuote),
  ]);
  if (!quote || quote.price <= 0n) {
    throw new PriceUnavailableError(asset, 'the oracle has none');
  }
  const priceObservedAt = Number(quote.timestamp);
  if (priceObservedAt + MAX_PRICE_AGE < ledger.closedAt) {
    throw new PriceUnavailableError(asset, 'the last one is more than a day old');
  }
  return { ...terms, price: quote.price, priceObservedAt };
}

/** Reads what a user holds as collateral and owes, for when it cannot be valued. */
export async function readBlendHoldings(
  view: View,
  pool: BlendPool,
  user: string,
): Promise<Holdings> {
  const { collateral, debt } = await readBlendBalances(view, pool.pool, user);
  const holdings = (
    balances: ReadonlyMap<number, bigint>,
    rate: 'supplyRate' | 'debtRate',
    rounding: Rounding,
  ) =>
    Promise.all(
      [...balances].map(async ([index, shares]) => {
        const terms = await readTerms(view, pool, index);
        const tokens = toTokens(shares, terms[rate], rounding);
        return {
          market: terms.asset,
          asset: terms.asset,
          amount: rescale(tokens, terms.decimals, 18, rounding),
        };
      }),
    );
  return {
    collateral: await holdings(collateral, 'supplyRate', 'down'),
    debt: await holdings(debt, 'debtRate', 'up'),
  };
}

/** Reads a user's balances, and the reserves that they touch. */
export async function readBlendState(
  view: View,
  ledger: LedgerInfo,
  pool: BlendPool,
  user: string,
): Promise<BlendState> {
  const { collateral, debt } = await readBlendBalances(view, pool.pool, user);
  const used = [...new Set([...collateral.keys(), ...debt.keys()])];
  const reserves = await Promise.all(
    used.map(async (index) => [index, await readBlendReserve(view, ledger, pool, index)] as const),
  );
  return { collateral, debt, reserves: new Map(reserves), priceDecimals: pool.priceDecimals };
}
