import type { Position } from './position.ts';
import { total } from './position.ts';
import { mulDiv, WAD } from './fixed.ts';

/** What one liquidation does to a borrower, in USD as wads. */
export interface Liquidation {
  /** Debt that somebody else pays. */
  readonly repaid: bigint;
  /** Collateral that the borrower gives up for it. */
  readonly taken: bigint;
}

/** What the borrower loses: the collateral that went beyond the debt it paid. */
export const costOf = ({ repaid, taken }: Liquidation): bigint => taken - repaid;

/**
 * The same position after its collateral loses value evenly, until it is about to be liquidated. For
 * when no single price gets there. One that is past that point comes back as it is.
 */
export function atTheLine(position: Position): Position {
  const [collateral, debt] = [
    total(position.collateral, 'weighted'),
    total(position.debt, 'weighted'),
  ];
  if (collateral <= debt) return position;
  const share = mulDiv(debt, WAD, collateral, 'up');
  return {
    ...position,
    collateral: position.collateral.map((leg) => ({
      ...leg,
      value: mulDiv(leg.value, share, WAD, 'down'),
      weighted: mulDiv(leg.weighted, share, WAD, 'down'),
    })),
  };
}
