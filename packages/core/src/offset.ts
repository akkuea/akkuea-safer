import { mulDiv, WAD } from './fixed.ts';
import { total, type Leg, type Position } from './position.ts';

/**
 * A loan can hold some of what it owes as collateral. Then it can pay with that: the protocol crosses one out
 * against the other, and nothing is sold. Here is what that does to health. All of it takes the price of that one
 * asset as it is, because a loan falls when its other collateral does.
 */

/** The collateral that could repay the debt of a market, or `null` if the loan holds none. */
export function reserveIn(position: Position, market: string): Leg | null {
  const held = position.collateral.find((leg) => leg.market === market);
  return held && held.amount > 0n ? held : null;
}

/**
 * Health after that repayment of `amount`, once prices have brought it to `from`. `null` when nothing is owed
 * any more.
 */
export function healthAfterOffset(
  position: Position,
  market: string,
  amount: bigint,
  from: bigint,
): bigint | null {
  const { owed, held } = sidesOf(position, market);
  const debt = total(position.debt, 'weighted');
  const left = debt - mulDiv(owed.weighted, amount, owed.amount, 'down');
  const taken = mulDiv(held.weighted, amount, held.amount, 'up');
  return left <= 0n ? null : mulDiv(debt * from - taken * WAD, 1n, left, 'down');
}

/**
 * How much to repay that way, as a wad, for health to go from `from` up to `target`. It is more than with money of
 * the wallet, because that collateral counted too. `null` when repaying all of that debt is not enough.
 */
export function offsetToReach(
  position: Position,
  market: string,
  from: bigint,
  target: bigint,
): bigint | null {
  if (from <= 0n || target <= from) {
    throw new RangeError('the target health must be above the other');
  }
  const { owed, held } = sidesOf(position, market);
  const debt = total(position.debt, 'weighted');
  // Each unit takes its weight off the debt, which counts `target` times, and off the collateral.
  const gain = target * owed.weighted * held.amount - WAD * held.weighted * owed.amount;
  if (gain <= 0n) return null;
  const amount = mulDiv(debt * (target - from) * owed.amount, held.amount, gain, 'up');
  return amount <= owed.amount ? amount : null;
}

/**
 * The lowest health at which the protocol still takes that repayment. Whatever takes collateral out has to leave
 * the loan within what the protocol would lend against the rest, which is stricter than not being liquidated. Zero
 * when it always does, and `null` when it never would, or when the loan does not hold and owe that much there.
 *
 * `lends` is what it lends against all of a collateral today, in USD as a wad, by market.
 */
export function lowestForOffset(
  position: Position,
  market: string,
  amount: bigint,
  lends: ReadonlyMap<string, bigint>,
): bigint | null {
  const sides = findSides(position, market);
  if (!sides || amount > sides.held.amount) return null;
  const { owed, held } = sides;
  const lent = ({ market: id }: Leg) => lends.get(id) ?? 0n;
  const others = position.collateral.filter((leg) => leg !== held);
  const debt = total(position.debt, 'weighted');
  const left = debt - mulDiv(owed.weighted, amount, owed.amount, 'down');
  const byReserve = mulDiv(lent(held), held.amount - amount, held.amount, 'down');
  const needed = left - byReserve;
  if (needed <= 0n) return 0n;
  const byOthers = others.reduce((sum, leg) => sum + lent(leg), 0n);
  if (byOthers <= 0n) return null;
  // The others can lose value until they lend no more than what is needed.
  const counts = mulDiv(total(others, 'weighted'), needed, byOthers, 'up') + held.weighted;
  return mulDiv(counts, WAD, debt, 'up');
}

function findSides(position: Position, market: string): { owed: Leg; held: Leg } | null {
  const owed = position.debt.find((leg) => leg.market === market);
  const held = reserveIn(position, market);
  return held && owed && owed.amount > 0n ? { owed, held } : null;
}

function sidesOf(position: Position, market: string): { owed: Leg; held: Leg } {
  const sides = findSides(position, market);
  if (!sides) {
    throw new RangeError(`the loan does not both hold and owe something in market ${market}`);
  }
  return sides;
}
