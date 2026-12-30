import {
  healthFactor,
  liquidationPoint,
  mulDiv,
  repayToReach,
  rescale,
  WAD,
  type Leg,
} from '@akkuea/safer-core';
import type { ValuedLoan } from './loans.ts';

/** One price that would start a liquidation if it moved alone. */
export interface Move {
  readonly asset: string;
  /** What to call the asset. */
  readonly name: string;
  readonly direction: 'falls' | 'rises';
  /** How far the price can move first, as a share of today's: a wad, so 0.05 is 5%. */
  readonly distance: bigint;
  /** The last price at which nothing happens yet, in dollars as a wad. */
  readonly price: bigint;
  /** Seconds between the price that the protocol uses and the ledger that was read. */
  readonly age: number;
}

/** How a loan is. */
export interface Risk {
  /** A wad, as every protocol counts it: liquidation can start below 1. Null when nothing is owed. */
  readonly health: bigint | null;
  /** Whether anyone can liquidate it now. */
  readonly liquidatable: boolean;
  /**
   * Each price that would start a liquidation, the shortest move first. Empty for a loan that no single price
   * can end. Rises past triple are left out.
   */
  readonly moves: readonly Move[];
}

const FAR = 2n * WAD;
const DECIMALS = 7;

/** Says how a loan is and what could end it, from what was read. It asks the network for nothing. */
export function riskOf({ position, prices, names, ledger }: ValuedLoan): Risk {
  const health = healthFactor(position);
  const moves = prices.flatMap(({ asset, usd, observedAt }): Move[] => {
    const point = liquidationPoint(position, asset);
    if (point.kind !== 'price') return [];
    const falls = point.multiple <= WAD;
    const distance = falls ? WAD - point.multiple : point.multiple - WAD;
    if (distance > FAR) return [];
    return [
      {
        asset,
        name: names[asset] ?? asset,
        direction: falls ? 'falls' : 'rises',
        distance,
        price: mulDiv(usd, point.multiple, WAD, falls ? 'up' : 'down'),
        age: Math.max(0, ledger.closedAt - observedAt),
      },
    ];
  });
  moves.sort((a, b) => (a.distance < b.distance ? -1 : 1));
  return { health, liquidatable: health !== null && health < WAD, moves };
}

/** A repayment that would change a loan. */
export interface Repayment {
  /** Which debt, as its protocol names it. */
  readonly market: string;
  readonly asset: string;
  readonly name: string;
  /** In whole tokens, as a wad. */
  readonly amount: bigint;
}

/**
 * What to repay for a loan to reach a health, of the debt that counts the most. When that debt is not
 * enough, all of it. Null when nothing is owed or the loan is already there.
 */
export function repaymentFor(
  { position, names }: Pick<ValuedLoan, 'position' | 'names'>,
  health: bigint,
): Repayment | null {
  const now = healthFactor(position);
  if (now === null || now >= health) return null;
  const debt = largest(position.debt);
  if (!debt) return null;
  const { market, asset } = debt;
  const needed = repayToReach(position, market, health) ?? debt.amount;
  // No token here is finer than this, and rounding up lands on the safe side.
  const payable = rescale(rescale(needed, 18, DECIMALS, 'up'), DECIMALS, 18, 'up');
  const amount = payable > debt.amount ? debt.amount : payable;
  return { market, asset, name: names[asset] ?? asset, amount };
}

export const largest = (debt: readonly Leg[]): Leg | undefined =>
  debt.toSorted((a, b) => (a.weighted > b.weighted ? -1 : 1))[0];
