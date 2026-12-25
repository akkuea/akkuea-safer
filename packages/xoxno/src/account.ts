import {
  createPosition,
  mulDiv,
  PriceUnavailableError,
  rescale,
  WAD,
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
type MarketKey = ReturnType<typeof marketKey>;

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

/** The same asset can be borrowed in several hubs, so a market is both. */
const marketId = ({ hub_id, asset }: MarketKey) => `hub${hub_id}:${asset}`;

const encodeKey = ({ hub_id, asset }: MarketKey) =>
  encode.struct({ hub_id: encode.u32(hub_id), asset: encode.address(asset) });

/**
 * Reads an account and the health factor that the controller reports for it. An account that does
 * not exist reads as an empty position.
 */
export async function readXoxnoAccount(
  view: View,
  { controller, account }: XoxnoAccountId,
): Promise<LendingAccount> {
  const args = [encode.u64(account)];
  const [supplied, borrowed] = await view(
    { contract: controller, method: 'get_account_positions', args },
    accountPositions,
  );
  const keys = [...supplied, ...borrowed].map(([key]) => key);
  if (keys.length === 0) {
    const position = createPosition({ collateral: [], debt: [] });
    return { position, prices: [], reportedHealth: null };
  }
  const markets = await readMarkets(view, controller, keys);
  const marketOf = (key: MarketKey) => {
    const market = markets.get(marketId(key));
    if (!market) throw new RangeError(`the controller left out market ${marketId(key)}`);
    return market;
  };
  const health = await view({ contract: controller, method: 'get_health_factor', args }, i128);

  const collateral = supplied.map(([key, held]): Leg => {
    const { supply_index, price_wad } = marketOf(key);
    const worth = appraise(held.scaled_amount, supply_index, price_wad, 'down');
    const threshold = BigInt(held.liquidation_threshold);
    return {
      market: marketId(key),
      asset: key.asset,
      ...worth,
      weighted: mulDiv(worth.value, threshold, BASIS_POINTS, 'down'),
    };
  });
  const debt = borrowed.map(([key, owed]): Leg => {
    const { borrow_index, price_wad } = marketOf(key);
    const worth = appraise(owed.scaled_amount, borrow_index, price_wad, 'up');
    return { market: marketId(key), asset: key.asset, ...worth, weighted: worth.value };
  });
  const prices = new Map(
    [...markets.values()].map(({ asset, price_wad, price_timestamp }) => [
      asset,
      { asset, usd: price_wad, observedAt: Number(price_timestamp) },
    ]),
  );

  return {
    position: createPosition({ collateral, debt }),
    prices: [...prices.values()],
    reportedHealth: health === NO_DEBT ? null : health,
  };
}

async function readMarkets(view: View, controller: string, keys: MarketKey[]) {
  const states = await view(
    {
      contract: controller,
      method: 'get_market_indexes_detailed',
      args: [encode.vec(keys.map(encodeKey))],
    },
    vec(marketState),
  );
  // The controller answers in the order of the keys it was given.
  return new Map(
    states.flatMap((state, index) => {
      const key = keys[index];
      if (!key) return [];
      if (!state.valid) {
        throw new PriceUnavailableError(key.asset, `oracle error ${state.error_code ?? 'unknown'}`);
      }
      return [[marketId(key), { ...state, asset: key.asset }] as const];
    }),
  );
}

/**
 * Amount and value of a balance, following the protocol's published formulas: apply the interest
 * index, go from 27 decimals to 18, then apply the price, rounding each step the same way.
 */
function appraise(scaled: bigint, index: bigint, price: bigint, rounding: Rounding) {
  const amount = rescale(mulDiv(scaled, index, RAY, rounding), 27, 18, rounding);
  return { amount, value: mulDiv(amount, price, WAD, rounding) };
}
