import {
  createPosition,
  mulDiv,
  PriceUnavailableError,
  rescale,
  WAD,
  type Holding,
  type Holdings,
  type LendingAccount,
  type Leg,
  type Rounding,
} from '@akkuea/safer-core';
import { decode, encode, type View } from '@akkuea/safer-soroban';

const { address, bool, i128, map, option, pair, struct, u32, u64, vec } = decode;

/** Balances and interest indexes are fixed-point with 27 decimals, and thresholds with 4. */
const RAY = 10n ** 27n;
const BASIS_POINTS = 10_000n;

/** What the controller answers as the health of an account without debt: the largest i128. */
const NO_DEBT = 2n ** 127n - 1n;

const marketKey = struct({ hub_id: u32, asset: address });
/** The same asset can be borrowed in several hubs, so a market is both. */
export type MarketKey = ReturnType<typeof marketKey>;

const accountPositions = pair(
  map(marketKey, struct({ scaled_amount: i128, liquidation_threshold: u32 })),
  map(marketKey, struct({ scaled_amount: i128 })),
);
const marketState = struct({
  supply_index: i128,
  borrow_index: i128,
  price_wad: i128,
  price_timestamp: u64,
  valid: bool,
  error_code: option(u32),
});

export interface XoxnoAccountId {
  /** The protocol's entry point. */
  readonly controller: string;
  /** The number of the position NFT. */
  readonly account: bigint;
}

export const marketId = ({ hub_id, asset }: MarketKey) => `hub${hub_id}:${asset}`;

const encodeKey = ({ hub_id, asset }: MarketKey) =>
  encode.struct({ hub_id: encode.u32(hub_id), asset: encode.address(asset) });

/**
 * The numbers of the accounts that an address owns, oldest first, and how many there are in all. It
 * reads no more than `limit` of them, because anyone can send an address more tokens.
 */
export async function readXoxnoAccountsOf(
  view: View,
  token: string,
  owner: string,
  limit = 20,
): Promise<{ accounts: bigint[]; total: number }> {
  const holder = encode.address(owner);
  const total = await view({ contract: token, method: 'balance', args: [holder] }, u32);
  const accounts = await Promise.all(
    Array.from({ length: Math.min(total, limit) }, (_, index) =>
      view(
        { contract: token, method: 'get_owner_token_id', args: [holder, encode.u32(index)] },
        u32,
      ),
    ),
  );
  return { accounts: accounts.sort((a, b) => a - b).map(BigInt), total };
}

/** What an account holds, before any price: scaled balances by market. */
export interface XoxnoBalances {
  readonly supplied: readonly (readonly [MarketKey, { scaled: bigint; threshold: bigint }])[];
  readonly borrowed: readonly (readonly [MarketKey, { scaled: bigint }])[];
}

/** Interest and price of one market. */
export type XoxnoMarket = ReturnType<typeof marketState>;

/** Markets by {@link marketId}. */
export type XoxnoMarkets = ReadonlyMap<string, XoxnoMarket>;

/** Reads the balances of an account. One that does not exist has none. */
export async function readXoxnoBalances(
  view: View,
  { controller, account }: XoxnoAccountId,
): Promise<XoxnoBalances> {
  const [supplied, borrowed] = await view(
    { contract: controller, method: 'get_account_positions', args: [encode.u64(account)] },
    accountPositions,
  );
  return {
    supplied: supplied.map(([key, held]) => [
      key,
      { scaled: held.scaled_amount, threshold: BigInt(held.liquidation_threshold) },
    ]),
    borrowed: borrowed.map(([key, owed]) => [key, { scaled: owed.scaled_amount }]),
  };
}

/** Reads the markets of some balances, all in one call. */
export async function readXoxnoMarkets(
  view: View,
  controller: string,
  keys: readonly MarketKey[],
): Promise<XoxnoMarkets> {
  const unique = [...new Map(keys.map((key) => [marketId(key), key])).values()];
  if (unique.length === 0) return new Map();
  const states = await view(
    {
      contract: controller,
      method: 'get_market_indexes_detailed',
      args: [encode.vec(unique.map(encodeKey))],
    },
    vec(marketState),
  );
  // The controller answers in the order of the keys it was given.
  return new Map(
    states.flatMap((state, index) => {
      const key = unique[index];
      return key ? [[marketId(key), state] as const] : [];
    }),
  );
}

/**
 * Values balances as the controller does. Throws {@link PriceUnavailableError} when it would refuse
 * a price.
 */
export function toLendingAccount(
  { supplied, borrowed }: XoxnoBalances,
  markets: XoxnoMarkets,
): LendingAccount {
  const usable = (key: MarketKey) => {
    const market = marketOf(markets, key);
    if (!market.valid) {
      throw new PriceUnavailableError(key.asset, `oracle error ${market.error_code ?? 'unknown'}`);
    }
    return market;
  };

  const collateral = supplied.map(([key, { scaled, threshold }]): Leg => {
    const { supply_index, price_wad } = usable(key);
    const worth = appraise(scaled, supply_index, price_wad, 'down');
    return {
      market: marketId(key),
      asset: key.asset,
      ...worth,
      weighted: mulDiv(worth.value, threshold, BASIS_POINTS, 'down'),
    };
  });
  const debt = borrowed.map(([key, { scaled }]): Leg => {
    const { borrow_index, price_wad } = usable(key);
    const worth = appraise(scaled, borrow_index, price_wad, 'up');
    return { market: marketId(key), asset: key.asset, ...worth, weighted: worth.value };
  });
  const prices = new Map(
    [...supplied, ...borrowed].map(([key]) => {
      const { price_wad, price_timestamp } = usable(key);
      return [
        key.asset,
        { asset: key.asset, usd: price_wad, observedAt: Number(price_timestamp) },
      ] as const;
    }),
  );
  return { position: createPosition({ collateral, debt }), prices: [...prices.values()] };
}

/** The amounts of some balances, which do not depend on a price that the controller accepts. */
export function toHoldings({ supplied, borrowed }: XoxnoBalances, markets: XoxnoMarkets): Holdings {
  const holding = (key: MarketKey, scaled: bigint, index: 'supply_index' | 'borrow_index') => {
    const rounding = index === 'supply_index' ? 'down' : 'up';
    const amount = toAmount(scaled, marketOf(markets, key)[index], rounding);
    return { market: marketId(key), asset: key.asset, amount } satisfies Holding;
  };
  return {
    collateral: supplied.map(([key, { scaled }]) => holding(key, scaled, 'supply_index')),
    debt: borrowed.map(([key, { scaled }]) => holding(key, scaled, 'borrow_index')),
  };
}

/** Reads what an account holds and owes, for when it cannot be valued. */
export async function readXoxnoHoldings(view: View, id: XoxnoAccountId): Promise<Holdings> {
  const balances = await readXoxnoBalances(view, id);
  return toHoldings(balances, await readXoxnoMarkets(view, id.controller, keysOf(balances)));
}

/**
 * Reads an account and the health factor that the controller reports for it. An account that does
 * not exist reads as an empty position.
 */
export async function readXoxnoAccount(view: View, id: XoxnoAccountId): Promise<LendingAccount> {
  const balances = await readXoxnoBalances(view, id);
  const keys = keysOf(balances);
  const account = toLendingAccount(balances, await readXoxnoMarkets(view, id.controller, keys));
  if (keys.length === 0) return { ...account, reportedHealth: null };

  const health = await view(
    { contract: id.controller, method: 'get_health_factor', args: [encode.u64(id.account)] },
    i128,
  );
  return { ...account, reportedHealth: health === NO_DEBT ? null : health };
}

const keysOf = ({ supplied, borrowed }: XoxnoBalances) =>
  [...supplied, ...borrowed].map(([key]) => key);

function marketOf(markets: XoxnoMarkets, key: MarketKey): XoxnoMarket {
  const market = markets.get(marketId(key));
  if (!market) throw new RangeError(`the controller left out market ${marketId(key)}`);
  return market;
}

/**
 * Amount and value of a balance, following the protocol's published formulas: apply the interest
 * index, go from 27 decimals to 18, then apply the price, rounding each step the same way.
 */
function appraise(scaled: bigint, index: bigint, price: bigint, rounding: Rounding) {
  const amount = toAmount(scaled, index, rounding);
  return { amount, value: mulDiv(amount, price, WAD, rounding) };
}

const toAmount = (scaled: bigint, index: bigint, rounding: Rounding) =>
  rescale(mulDiv(scaled, index, RAY, rounding), 27, 18, rounding);
