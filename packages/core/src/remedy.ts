import { mulDiv, WAD, type Rounding } from './fixed.ts';
import { createPosition, total, type Leg, type Position } from './position.ts';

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
 * How much of its asset to repay in one market, as a wad, once prices have brought health down to `from`,
 * for it to go up to `target`. It is the same whichever collateral fell, because a repayment changes health by
 * a share that depends on the debt alone. It is not exact when they owe what fell too. `null` when repaying all of that market's debt is not enough.
 */
export function repayFrom(
  position: Position,
  market: string,
  from: bigint,
  target: bigint,
): bigint | null {
  const leg = findLeg(position.debt, market);
  if (from <= 0n || target <= from)
    throw new RangeError('the target health must be above the other');
  if (target <= WAD) throw new RangeError('the target health must be above 1');
  if (leg.weighted === 0n) return null;
  // What is left of the debt has to be from / target of it.
  const excess = total(position.debt, 'weighted') * (target - from);
  const repayment = mulDiv(excess, leg.amount, target * leg.weighted, 'up');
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

/** The position after repaying `amount` in one market, at the same prices. */
export function withRepayment(position: Position, market: string, amount: bigint): Position {
  const leg = findLeg(position.debt, market);
  if (amount > leg.amount) throw new RangeError(`more than the debt in market ${market}`);
  const repaid = resize(leg, leg.amount - amount, 'up');
  return createPosition({
    collateral: position.collateral,
    debt: position.debt.map((other) => (other === leg ? repaid : other)),
  });
}

/** The position after adding `amount` to a collateral that it already has, at the same prices. */
export function withDeposit(position: Position, market: string, amount: bigint): Position {
  const leg = findLeg(position.collateral, market);
  const grown = resize(leg, leg.amount + amount, 'down');
  return createPosition({
    collateral: position.collateral.map((other) => (other === leg ? grown : other)),
    debt: position.debt,
  });
}

/** A leg with another amount. An empty one has no price to go by, so it stays empty. */
function resize(leg: Leg, amount: bigint, rounding: Rounding): Leg {
  if (leg.amount === 0n) return leg;
  return {
    ...leg,
    amount,
    value: mulDiv(leg.value, amount, leg.amount, rounding),
    weighted: mulDiv(leg.weighted, amount, leg.amount, rounding),
  };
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
