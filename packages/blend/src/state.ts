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

export interface BlendAccountId {
  /** A Blend v2 pool. */
  readonly pool: string;
  readonly user: string;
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

export async function readBlendState(
  view: View,
  ledger: LedgerInfo,
  { pool, user }: BlendAccountId,
): Promise<BlendState> {
  const [{ collateral, liabilities }, assets, { oracle }] = await Promise.all([
    view({ contract: pool, method: 'get_positions', args: [encode.address(user)] }, userPositions),
    view({ contract: pool, method: 'get_reserve_list' }, vec(address)),
    view({ contract: pool, method: 'get_config' }, poolConfig),
  ]);

  const readReserve = async (index: number): Promise<Reserve> => {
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
  };

  const used = new Set([...collateral, ...liabilities].map(([index]) => index));
  const [priceDecimals, reserves] = await Promise.all([
    view({ contract: oracle, method: 'decimals' }, u32),
    Promise.all([...used].map(async (index) => [index, await readReserve(index)] as const)),
  ]);
  return {
    collateral: new Map(collateral),
    debt: new Map(liabilities),
    reserves: new Map(reserves),
    priceDecimals,
  };
}
