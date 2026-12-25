import {
  depositToReach,
  healthFactor,
  liquidationPoint,
  mulDiv,
  parseWad,
  repayToReach,
  WAD,
  withDeposit,
  withRepayment,
  type Leg,
  type Position,
} from '@akkuea/safer-core';
import type { ValuedLoan } from '../shared/loans.ts';
import { decimalsFor, toShown } from './format.ts';

/** One price that would start a liquidation if it moved alone. */
export interface Trigger {
  readonly asset: string;
  readonly direction: 'falls' | 'rises';
  /** How far the price can move first, as a share of today's. */
  readonly distance: bigint;
  /** The last safe price, rounded toward today's. */
  readonly price: bigint;
}

/** Past a doubling, a rise is not a warning worth reading. */
const FAR = 2n * WAD;

/** What would start a liquidation, nearest first. Empty when one is open already. */
export function triggers({ position, prices }: ValuedLoan): Trigger[] {
  return prices
    .flatMap(({ asset, usd }): Trigger[] => {
      const point = liquidationPoint(position, asset);
      if (point.kind !== 'price' || point.multiple > FAR) return [];
      const falls = point.multiple <= WAD;
      return [
        {
          asset,
          direction: falls ? 'falls' : 'rises',
          distance: falls ? WAD - point.multiple : point.multiple - WAD,
          price: mulDiv(usd, point.multiple, WAD, falls ? 'up' : 'down'),
        },
      ];
    })
    .sort((a, b) => (a.distance < b.distance ? -1 : 1));
}

export type Way = Pick<Trigger, 'asset' | 'direction'>;

/** How far a price can move before liquidation, or `null` when no move that way starts one. */
export function roomFor(position: Position, { asset, direction }: Way): bigint | null {
  const point = liquidationPoint(position, asset);
  if (point.kind === 'liquidatable') return 0n;
  if (point.kind === 'unreachable') return null;
  if (direction === 'falls') return point.multiple <= WAD ? WAD - point.multiple : null;
  return point.multiple >= WAD ? point.multiple - WAD : null;
}

export type Level =
  /** Anyone can liquidate it. */
  | 'open'
  /** Under 5% away. */
  | 'edge'
  /** Under 15% away. */
  | 'close'
  | 'room'
  /** Its price is too old to say how much room there is. */
  | 'unsure'
  | 'none';

/** After an hour a price says little about a market that moves. */
export const OLD_PRICE = 60 * 60;

const EDGE = parseWad('0.05');
const CLOSE = parseWad('0.15');

/** Sums a loan up. An old price hides danger but never a danger that already shows. */
export function levelOf(loan: ValuedLoan): Level {
  const health = healthFactor(loan.position);
  if (health === null) return 'none';
  if (health < WAD) return 'open';
  const [nearest] = triggers(loan);
  if (!nearest) return 'room';
  if (nearest.distance < EDGE) return 'edge';
  if (ageAtRead(loan, nearest.asset) > OLD_PRICE) return 'unsure';
  return nearest.distance < CLOSE ? 'close' : 'room';
}

/** Seconds between the price and the ledger that used it. */
export function ageAtRead({ prices, ledger }: ValuedLoan, asset: string): number {
  const quote = prices.find((price) => price.asset === asset);
  return quote ? Math.max(0, ledger.closedAt - quote.observedAt) : 0;
}

/** Whether the protocol reports another health factor than ours. */
export const disagrees = ({ position, reportedHealth }: ValuedLoan): boolean =>
  reportedHealth !== undefined && reportedHealth !== healthFactor(position);

/** A price that moves by some thousandths, up or down. */
export const moved = (thousandths: number): bigint => (WAD * BigInt(1000 + thousandths)) / 1000n;

/** Something the borrower could do. */
export interface Plan {
  readonly kind: 'repay' | 'add';
  readonly market: string;
  readonly amount: bigint;
}

export const GOALS = ['1.25', '1.5', '2'].map(parseWad);
const USUAL_GOAL = parseWad('1.5');
const HIGH_GOAL = parseWad('3');

export const sideOf = (position: Position, kind: Plan['kind']): readonly Leg[] =>
  kind === 'repay' ? position.debt : position.collateral.filter(({ weighted }) => weighted > 0n);

const legOf = (position: Position, { kind, market }: Omit<Plan, 'amount'>): Leg | undefined =>
  sideOf(position, kind).find((leg) => leg.market === market);

/** Decimals to show of a leg's amounts. */
export const decimalsOf = ({ value, amount }: Leg): number =>
  amount === 0n ? 2 : decimalsFor(mulDiv(value, WAD, amount, 'down'));

/** The largest amount worth offering: the whole debt, or what triples the safety. */
export function mostFor(position: Position, way: Omit<Plan, 'amount'>): bigint {
  const leg = legOf(position, way);
  if (!leg) return 0n;
  if (way.kind === 'repay') return leg.amount;
  const plenty = depositToReach(position, way.market, HIGH_GOAL) ?? 0n;
  const quarter = leg.amount / 4n;
  return toShown(plenty > quarter ? plenty : quarter, decimalsOf(leg), 'up');
}

/** The plan that brings health to a goal, or as near as that market allows. */
export function planFor(
  position: Position,
  way: Omit<Plan, 'amount'>,
  goal: bigint = USUAL_GOAL,
): Plan {
  const leg = legOf(position, way);
  if (!leg) return { ...way, amount: 0n };
  const needed =
    way.kind === 'repay'
      ? repayToReach(position, way.market, goal)
      : depositToReach(position, way.market, goal);
  const most = mostFor(position, way);
  const shown = needed === null ? most : toShown(needed, decimalsOf(leg), 'up');
  return { ...way, amount: shown > most ? most : shown };
}

/** The first thing to suggest: repaying the debt that counts the most. */
export function firstPlan(position: Position): Plan | null {
  const [largest] = [...position.debt].sort((a, b) => (a.weighted > b.weighted ? -1 : 1));
  return largest ? planFor(position, { kind: 'repay', market: largest.market }) : null;
}

export const applyPlan = (position: Position, { kind, market, amount }: Plan): Position =>
  kind === 'repay'
    ? withRepayment(position, market, amount)
    : withDeposit(position, market, amount);

/** Nearest to liquidation first. Loans that cannot be judged come right after the open ones. */
export function byUrgency(a: ValuedLoan, b: ValuedLoan): number {
  return urgency(a) - urgency(b);
}

function urgency(loan: ValuedLoan): number {
  const level = levelOf(loan);
  if (level === 'open') return -1;
  if (level === 'none') return Infinity;
  const [nearest] = triggers(loan);
  // Only an order, so a number is precise enough.
  return nearest ? Number(nearest.distance) : Number.MAX_VALUE;
}
