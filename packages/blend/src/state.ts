import { PriceUnavailableError } from '@akkuea/safer-core';
import { decode, encode, type LedgerInfo, type View } from '@akkuea/safer-soroban';

const { address, i128, map, option, struct, u32, u64, vec } = decode;

const poolConfig = struct({ oracle: address });
const shares = map(u32, i128);
const userPositions = struct({ collateral: shares, liabilities: shares });
const reserveInfo = struct({
  config: struct({ decimals: u32, c_factor: u32, l_factor: u32 }),
  data: struct({ b_rate: i128, d_rate: i128 }),
});
const oracleQuote = option(struct({ price: i128, timestamp: u64 }));

/** The pool refuses a price older than this, in seconds. */
const MAX_PRICE_AGE = 24 * 60 * 60;

/** What never changes about a pool, apart from new reserves at the end of the list. */
export interface BlendPool {
  readonly pool: string;
  readonly oracle: string;
  readonly priceDecimals: number;
  /** The asset of each reserve, by index. */
  readonly assets: readonly string[];
}

/** A reserve that the user holds or owes, in the pool's own units. */
export interface Reserve {
  readonly asset: string;
  readonly decimals: number;
  /** Shares of value that count as collateral and as debt, with 7 decimals. */
  readonly collateralFactor: bigint;
  readonly liabilityFactor: bigint;
  /** Tokens for one share of supply and one share of debt, with 12 decimals. */
  readonly supplyRate: bigint;
  readonly debtRate: bigint;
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
  const [{ oracle }, assets] = await Promise.all([
    view({ contract: pool, method: 'get_config' }, poolConfig),
    view({ contract: pool, method: 'get_reserve_list' }, vec(address)),
  ]);
  const priceDecimals = await view({ contract: oracle, method: 'decimals' }, u32);
  return { pool, oracle, priceDecimals, assets };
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

/** Throws {@link PriceUnavailableError} when the pool would refuse the reserve's price. */
export async function readBlendReserve(
  view: View,
  ledger: LedgerInfo,
  { pool, oracle, assets }: BlendPool,
  index: number,
): Promise<Reserve> {
  const asset = assets[index];
  if (asset === undefined) throw new RangeError(`pool ${pool} has no reserve ${index}`);
  const token = encode.address(asset);
  const [{ config, data }, quote] = await Promise.all([
    view({ contract: pool, method: 'get_reserve', args: [token] }, reserveInfo),
    view(
      { contract: oracle, method: 'lastprice', args: [encode.variant('Stellar', token)] },
      oracleQuote,
    ),
  ]);
  if (!quote || quote.price <= 0n) {
    throw new PriceUnavailableError(asset, 'the oracle has none');
  }
  const priceObservedAt = Number(quote.timestamp);
  if (priceObservedAt + MAX_PRICE_AGE < ledger.closedAt) {
    throw new PriceUnavailableError(asset, 'the last one is more than a day old');
  }
  return {
    asset,
    decimals: config.decimals,
    collateralFactor: BigInt(config.c_factor),
    liabilityFactor: BigInt(config.l_factor),
    supplyRate: data.b_rate,
    debtRate: data.d_rate,
    price: quote.price,
    priceObservedAt,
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
