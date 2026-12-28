/**
 * What a liquidation costs on XOXNO. This file asks nothing of the network and needs no Stellar
 * library, so a browser can load it alone.
 */
import { mulDiv, total, WAD, type Liquidation, type Position } from '@akkuea/safer-core';

const BASIS_POINTS = 10_000n;

/** The contract closes a loan rather than leave less debt than this, in USD. */
const LEAST_DEBT = 5n * WAD;

/** How the group of assets that a loan belongs to is liquidated. XOXNO calls the group a spoke. */
export interface LiquidationCurve {
  /** The health that a liquidation brings the loan back to. */
  readonly targetHealth: bigint;
  /** At this health and below, the bonus grows as much as it can. */
  readonly lowestHealth: bigint;
  /** How much of the possible growth is given, in basis points. */
  readonly growth: number;
}

/** What decides the cost, besides the position itself. */
export interface LiquidationTerms extends LiquidationCurve {
  /** What a liquidator earns on each collateral, by market, in basis points. */
  readonly bonuses: Readonly<Record<string, number>>;
}

/**
 * The most that one liquidation can take now, by the protocol's published rules: the bonus grows as
 * health falls, and the repayment is the one that brings health back to its target. A position that
 * is about to be liquidated is treated as if it were.
 *
 * Two details are left out. The contract splits some collateral, such as tokenized shares, only in
 * whole units, and an account whose collateral it cannot seize now is not liquidated at all.
 */
export function largestLiquidation(
  { collateral, debt }: Position,
  { bonuses, targetHealth, lowestHealth, growth }: LiquidationTerms,
): Liquidation & { readonly bonus: number } {
  const [held, counted, owed] = [
    total(collateral, 'value'),
    total(collateral, 'weighted'),
    total(debt, 'value'),
  ];
  if (held === 0n || owed === 0n) return { repaid: 0n, taken: 0n, bonus: 0 };
  const quote = (repaid: bigint, bonus: bigint) => {
    const taken = mulDiv(repaid, BASIS_POINTS + bonus, BASIS_POINTS, 'down');
    return { repaid, taken: least(taken, held), bonus: Number(bonus) };
  };

  // Past this bonus, a liquidation would leave the loan worse than it found it.
  const threshold = mulDiv(counted, BASIS_POINTS, held, 'up');
  const highest = threshold === 0n ? 0n : ((BASIS_POINTS - threshold) * BASIS_POINTS) / threshold;
  const weighed = collateral.reduce(
    (sum, { market, value }) => sum + value * BigInt(bonuses[market] ?? 0),
    0n,
  );
  const base = least(divide(weighed, held), highest);

  if (held < owed) {
    // What is left does not cover the debt, so all of it goes.
    return quote(least(mulDiv(held, BASIS_POINTS, BASIS_POINTS + base, 'down'), owed), base);
  }
  const health = mulDiv(counted, WAD, owed, 'down');
  const room = (held * BASIS_POINTS) / owed - BASIS_POINTS;
  if (health < WAD && room < base) return quote(owed, room);

  const fall = targetHealth - health;
  const span = targetHealth - lowestHealth;
  const scale = fall <= 0n ? 0n : span <= 0n ? WAD : least(mulDiv(fall, WAD, span, 'down'), WAD);
  const grown = base + divide((highest - base) * scale * BigInt(growth), WAD * BASIS_POINTS);
  const bonus = health < WAD ? least(grown, room) : grown;

  const most = least(mulDiv(held, BASIS_POINTS, BASIS_POINTS + bonus, 'down'), owed);
  // Paying one dollar removes one of debt and this much of the collateral that counts.
  const lost = (counted * (BASIS_POINTS + bonus) * WAD) / (held * BASIS_POINTS);
  const missing = mulDiv(targetHealth, owed, WAD, 'down') - counted;
  const ideal =
    targetHealth <= lost || missing <= 0n
      ? most
      : least(divide(missing * WAD, targetHealth - lost), most);
  const left = owed - ideal;
  return quote(left > 0n && left < LEAST_DEBT ? owed : ideal, bonus);
}

const least = (a: bigint, b: bigint) => (a < b ? a : b);

/** Division rounded to the nearest, for operands that are not negative. */
const divide = (a: bigint, b: bigint) => (a + b / 2n) / b;
