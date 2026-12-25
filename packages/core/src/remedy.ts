import { mulDiv, WAD } from './fixed.ts';
import { total, type Leg, type Position } from './position.ts';

/**
 * How much of its asset to repay in one market, as a wad, to bring health up to `target`. Zero when
 * it is already there, and `null` when repaying all of that market's debt is not enough.
 */
export function repayToReach(position: Position, market: string, target: bigint): bigint | null {
  const leg = findLeg(position.debt, market);
  const shortfall = shortfallTo(position, target);
  if (shortfall === 0n) return 0n;
  if (leg.weighted === 0n) return null;
  // Each unit repaid removes weighted / amount from the debt, which counts `target` times.
  const repayment = mulDiv(shortfall, leg.amount, target * leg.weighted, 'up');
  return repayment <= leg.amount ? repayment : null;
}

/**
 * How much of its asset to add as collateral in one market, as a wad, to bring health up to
 * `target`. Zero when it is already there, and `null` when that market does not count as collateral.
 */
export function depositToReach(position: Position, market: string, target: bigint): bigint | null {
  const leg = findLeg(position.collateral, market);
  const shortfall = shortfallTo(position, target);
  if (shortfall === 0n) return 0n;
  if (leg.weighted === 0n) return null;
  return mulDiv(shortfall, leg.amount, WAD * leg.weighted, 'up');
}

/** Weighted collateral missing to reach `target`, scaled by 10^36. */
function shortfallTo(position: Position, target: bigint): bigint {
  if (target <= WAD) throw new RangeError('the target health must be above 1');
  const missing =
    total(position.debt, 'weighted') * target - total(position.collateral, 'weighted') * WAD;
  return missing > 0n ? missing : 0n;
}

function findLeg(legs: readonly Leg[], market: string): Leg {
  const leg = legs.find((candidate) => candidate.market === market);
  if (!leg) throw new RangeError(`the position has nothing in market ${market}`);
  return leg;
}
