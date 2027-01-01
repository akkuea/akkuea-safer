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
import { ContractError, decode, encode, type View } from '@akkuea/safer-soroban';
import type { LiquidationCurve, LiquidationTerms } from './liquidation.ts';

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
  map(
    marketKey,
    struct({ scaled_amount: i128, liquidation_threshold: u32, liquidation_bonus: u32 }),
  ),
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

/** What {@link marketId} names. */
export function marketOfId(id: string): MarketKey {
  const [, hub, asset] = /^hub(\d+):(\w+)$/.exec(id) ?? [];
  if (hub === undefined || asset === undefined) throw new RangeError(`not a market: ${id}`);
  return { hub_id: Number(hub), asset };
}

export const encodeKey = ({ hub_id, asset }: MarketKey) =>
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
  readonly supplied: readonly (readonly [
    MarketKey,
    { scaled: bigint; threshold: bigint; bonus: number },
  ])[];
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
      {
        scaled: held.scaled_amount,
        threshold: BigInt(held.liquidation_threshold),
        bonus: held.liquidation_bonus,
      },
    ]),
    borrowed: borrowed.map(([key, owed]) => [key, { scaled: owed.scaled_amount }]),
  };
}

/** Markets to ask for in one call. All of them at once is more work than the network allows. */
const MOST_MARKETS = 8;

/** Reads the markets of some balances. */
export async function readXoxnoMarkets(
  view: View,
  controller: string,
  keys: readonly MarketKey[],
): Promise<XoxnoMarkets> {
  const unique = [...new Map(keys.map((key) => [marketId(key), key])).values()];
  const batches = Array.from({ length: Math.ceil(unique.length / MOST_MARKETS) }, (_, index) =>
    unique.slice(index * MOST_MARKETS, (index + 1) * MOST_MARKETS),
  );
  const states = await Promise.all(
    batches.map((batch) =>
      view(
        {
          contract: controller,
          method: 'get_market_indexes_detailed',
          args: [encode.vec(batch.map(encodeKey))],
        },
        vec(marketState),
      ),
    ),
  );
  // The controller answers in the order of the keys it was given.
  return new Map(
    states.flat().flatMap((state, index) => {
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

/** An account, or what it holds when the controller has no price for some of it. */
export type XoxnoReading =
  | { readonly account: LendingAccount; readonly bonuses: LiquidationTerms['bonuses'] }
  | { readonly holdings: Holdings; readonly refused: PriceUnavailableError };

/**
 * Reads an account and the health factor that the controller reports for it. An account that does
 * not exist reads as an empty position.
 */
export async function readXoxnoAccount(
  view: View,
  { controller, account }: XoxnoAccountId,
): Promise<LendingAccount> {
  const [reading] = await readXoxnoAccounts(view, controller, [account]);
  if (!reading || 'refused' in reading) throw reading?.refused ?? new RangeError('no account');
  return reading.account;
}

/**
 * Reads several accounts together, because they share markets. Balances read a moment ago, in any
 * ledger, say which markets to expect. Then every call goes out at once, which matters on a slow
 * server: all of it has to arrive before the next ledger.
 */
export async function readXoxnoAccounts(
  view: View,
  controller: string,
  accounts: readonly bigint[],
  earlier: readonly XoxnoBalances[] = [],
): Promise<XoxnoReading[]> {
  const [all, expected, healths] = await Promise.all([
    Promise.all(accounts.map((account) => readXoxnoBalances(view, { controller, account }))),
    readXoxnoMarkets(view, controller, earlier.flatMap(keysOf)),
    Promise.all(accounts.map((account) => readHealth(view, { controller, account }))),
  ]);
  const missing = all.flatMap(keysOf).filter((key) => !expected.has(marketId(key)));
  const markets = new Map([...expected, ...(await readXoxnoMarkets(view, controller, missing))]);

  return all.map((balances, index) => {
    try {
      const account = toLendingAccount(balances, markets);
      const bonuses = Object.fromEntries(
        balances.supplied.map(([key, { bonus }]) => [marketId(key), bonus]),
      );
      if (keysOf(balances).length === 0) {
        return { account: { ...account, reportedHealth: null }, bonuses };
      }
      const reportedHealth = healths[index] ?? null;
      if (reportedHealth instanceof ContractError) throw reportedHealth;
      return { account: { ...account, reportedHealth }, bonuses };
    } catch (error) {
      if (!(error instanceof PriceUnavailableError)) throw error;
      return { holdings: toHoldings(balances, markets), refused: error };
    }
  });
}

/**
 * The group of assets that an account was opened in, which XOXNO calls its spoke. `null` for an
 * account that does not exist.
 */
export async function readSpokeOf(
  view: View,
  { controller, account }: XoxnoAccountId,
): Promise<number | null> {
  try {
    const { spoke_id } = await view(
      { contract: controller, method: 'get_account_attributes', args: [encode.u64(account)] },
      struct({ spoke_id: u32 }),
    );
    return spoke_id;
  } catch (error) {
    if (error instanceof ContractError) return null;
    throw error;
  }
}

/**
 * The share of the value of each collateral that the controller lends against for an account, in hundredths of a
 * percent, by {@link marketId}.
 */
export async function readLoanToValues(
  view: View,
  { controller, account }: XoxnoAccountId,
): Promise<ReadonlyMap<string, bigint>> {
  const [supplied] = await view(
    { contract: controller, method: 'get_account_positions', args: [encode.u64(account)] },
    pair(map(marketKey, struct({ loan_to_value: u32 })), map(marketKey, struct({}))),
  );
  return new Map(supplied.map(([key, held]) => [marketId(key), BigInt(held.loan_to_value)]));
}

/** Reads how the accounts of a spoke are liquidated. */
export async function readLiquidationCurve(
  view: View,
  controller: string,
  spoke: number,
): Promise<LiquidationCurve> {
  const curve = await view(
    { contract: controller, method: 'get_spoke', args: [encode.u32(spoke)] },
    struct({
      liquidation_target_hf_wad: i128,
      hf_for_max_bonus_wad: i128,
      liquidation_bonus_factor_bps: u32,
    }),
  );
  return {
    targetHealth: curve.liquidation_target_hf_wad,
    lowestHealth: curve.hf_for_max_bonus_wad,
    growth: curve.liquidation_bonus_factor_bps,
  };
}

/** The controller refuses to say when an account is empty, or when it has no price for it. */
async function readHealth(
  view: View,
  { controller, account }: XoxnoAccountId,
): Promise<bigint | null | ContractError> {
  try {
    const args = [encode.u64(account)];
    const health = await view({ contract: controller, method: 'get_health_factor', args }, i128);
    return health === NO_DEBT ? null : health;
  } catch (error) {
    if (error instanceof ContractError) return error;
    throw error;
  }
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
