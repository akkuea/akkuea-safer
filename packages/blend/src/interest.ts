import { mulDiv, rescale } from '@akkuea/safer-core';
import { decode, encode, type View } from '@akkuea/safer-soroban';

const { i128, struct, u32 } = decode;

const reserveInterest = struct({
  config: struct({ util: u32, r_base: u32, r_one: u32, r_two: u32, r_three: u32 }),
  data: struct({ b_rate: i128, d_rate: i128, b_supply: i128, d_supply: i128, ir_mod: i128 }),
});
type ReserveInterest = ReturnType<typeof reserveInterest>;

/** Rates, uses and shares of a pool have 7 decimals. */
const ONE = 10n ** 7n;
/** From here on the last stretch of the curve begins, in every reserve. */
const NEARLY_ALL = 9_500_000n;

/** What a year adds to what is supplied and to what is owed, as shares of them, as wads. */
export interface YearlyRates {
  readonly collateral: bigint;
  readonly debt: bigint;
}

/**
 * What a reserve charges and pays now. The pool has no method that says it, so this follows what it documents:
 * https://docs.blend.capital/pool-creators/adding-assets/interest-rates. `bun run verify:interest` compares it with
 * what the pool really adds.
 */
export async function readBlendRates(
  view: View,
  { pool, backstopShare }: { readonly pool: string; readonly backstopShare: bigint },
  asset: string,
): Promise<YearlyRates> {
  const reserve = await view(
    { contract: pool, method: 'get_reserve', args: [encode.address(asset)] },
    reserveInterest,
  );
  return ratesOf(reserve, backstopShare);
}

/** The rates of a reserve, from its settings and how much of it is lent. */
export function ratesOf({ config, data }: ReserveInterest, backstopShare: bigint): YearlyRates {
  const supplied = data.b_supply * data.b_rate;
  const owed = data.d_supply * data.d_rate;
  const used = supplied === 0n ? 0n : owed >= supplied ? ONE : mulDiv(owed, ONE, supplied, 'up');
  const debt = mulDiv(curve(used, config), data.ir_mod, ONE, 'up') + steep(used, config);
  // Whoever supplies gets what whoever owes pays, for the part that is lent, without what insures the pool.
  const collateral = mulDiv(debt * used, ONE - backstopShare, ONE * ONE, 'down');
  return { collateral: rescale(collateral, 7, 18, 'down'), debt: rescale(debt, 7, 18, 'up') };
}

type Curve = ReserveInterest['config'];

/** The part of the rate that the pool raises and lowers by itself, to bring use back to its target. */
function curve(used: bigint, { util, r_base, r_one, r_two }: Curve): bigint {
  const target = BigInt(util);
  const low = BigInt(r_base);
  const part = (share: bigint, whole: bigint, rate: number) =>
    mulDiv(share, BigInt(rate), whole, 'up');
  if (used === 0n) return low;
  if (used <= target) return low + part(used, target, r_one);
  const high = low + BigInt(r_one);
  if (used >= NEARLY_ALL) return high + BigInt(r_two);
  return high + part(used - target, NEARLY_ALL - target, r_two);
}

/** What the last stretch adds. */
const steep = (used: bigint, { r_three }: Curve): bigint =>
  used <= NEARLY_ALL ? 0n : mulDiv(used - NEARLY_ALL, BigInt(r_three), ONE - NEARLY_ALL, 'up');
