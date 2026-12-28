import { costliestAuction, ledgersUntil, takenAfter } from '@akkuea/safer-blend/liquidation';
import {
  atTheLine,
  costOf,
  parseWad,
  total,
  WAD,
  withPrices,
  type Liquidation,
  type Position,
} from '@akkuea/safer-core';
import { largestLiquidation } from '@akkuea/safer-xoxno/liquidation';
import type { ValuedLoan } from '../shared/loans.ts';
import type { Trigger } from './risk.ts';

/** What liquidators in the Fixed v2.1 pool settled for in December 2026: about 1% of what they pay. */
const USUAL_GAIN = parseWad('0.01');

/** What one liquidation would do to a loan, in USD as wads. */
export interface Cost extends Liquidation {
  readonly lost: bigint;
  /** All the collateral and all the debt, at the same prices. */
  readonly held: bigint;
  readonly owed: bigint;
  /** What the loss would be if somebody took the auction as soon as it paid. Only on Blend. */
  readonly early?: bigint;
}

/** Where to work the cost out: at the start of a liquidation, or further on if a price went past. */
export function positionAt(
  { position }: ValuedLoan,
  trigger: Trigger | undefined,
  move: bigint,
): Position {
  if (!trigger) return atTheLine(position);
  const change = move > trigger.distance ? move : trigger.distance;
  const multiple = trigger.direction === 'falls' ? WAD - change : WAD + change;
  return withPrices(position, new Map([[trigger.asset, multiple]]));
}

/** The largest liquidation at these prices, or `null` when we do not know the rules or there is none. */
export function costAt({ source, liquidation }: ValuedLoan, position: Position): Cost | null {
  const [held, owed] = [total(position.collateral, 'value'), total(position.debt, 'value')];
  if (source.protocol === 'xoxno') {
    if (!liquidation) return null;
    const quote = largestLiquidation(position, liquidation);
    return { ...quote, lost: costOf(quote), held, owed };
  }
  const quote = costliestAuction(position);
  if (!quote) return null;
  const early = costOf(takenAfter(quote, ledgersUntil(quote, USUAL_GAIN)));
  return { ...quote, lost: costOf(quote), held, owed, early };
}
