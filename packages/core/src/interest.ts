import { healthFactor, total, type Leg, type Position } from './position.ts';
import { mulDiv, WAD } from './fixed.ts';

/** What a year adds to what is in each market, as a share of it: a wad, so 0.08 is 8%. */
export interface Rates {
  readonly collateral: Readonly<Record<string, bigint>>;
  readonly debt: Readonly<Record<string, bigint>>;
}

/** What interest does to a loan while nobody touches it. */
export interface Interest {
  /** What a year adds to all of the collateral and to all of the debt, as shares of them. */
  readonly collateral: bigint;
  readonly debt: bigint;
  /**
   * After how many whole days it can be liquidated, if no price and no rate changed. Zero when it can be now, and
   * `null` when that is further away than {@link FURTHEST_DAY}.
   */
  readonly days: number | null;
}

/** Five years. Nobody knows what rates do until then. */
export const FURTHEST_DAY = 5 * 365;

/** Says what interest alone does to a loan. `null` when nothing is owed, or a market has no rate. */
export function interestOf(position: Position, rates: Rates): Interest | null {
  const health = healthFactor(position);
  if (health === null) return null;
  const grown = (legs: readonly Leg[], by: Readonly<Record<string, bigint>>) =>
    legs.flatMap(({ market, value, weighted }) => {
      const rate = by[market];
      return rate === undefined ? [] : [{ value, weighted, rate }];
    });
  const collateral = grown(position.collateral, rates.collateral);
  const debt = grown(position.debt, rates.debt);
  if (collateral.length + debt.length < position.collateral.length + position.debt.length)
    return null;

  const yearly = (legs: typeof debt, value: bigint) =>
    value === 0n ? 0n : legs.reduce((sum, leg) => sum + leg.value * leg.rate, 0n) / value;
  const shown = {
    collateral: yearly(collateral, total(position.collateral, 'value')),
    debt: yearly(debt, total(position.debt, 'value')),
  };

  // Both protocols add interest to interest, so each day starts from what the one before left.
  let have = collateral.map(({ weighted, rate }) => ({ weighted, rate }));
  let owe = debt.map(({ weighted, rate }) => ({ weighted, rate }));
  const sum = (legs: typeof owe) => legs.reduce((all, { weighted }) => all + weighted, 0n);
  const nextDay = (legs: typeof owe, rounding: 'up' | 'down') =>
    legs.map(({ weighted, rate }) => ({
      weighted: mulDiv(weighted, YEAR + rate, YEAR, rounding),
      rate,
    }));
  for (let days = 0; days <= FURTHEST_DAY; days++) {
    if (sum(have) < sum(owe)) return { ...shown, days };
    have = nextDay(have, 'down');
    owe = nextDay(owe, 'up');
  }
  return { ...shown, days: null };
}

const YEAR = 365n * WAD;
