import {
  depositToReach,
  healthFactor,
  liquidationPoint,
  mulDiv,
  offsetToReach,
  parseWad,
  repayFrom,
  reserveIn,
  repayToReach,
  WAD,
  withDeposit,
  withRepayment,
  type Leg,
  type Position,
} from '@akkuea/safer-core';
import type { ValuedLoan } from '../shared/loans.ts';
import { decimalsFor, toShown } from './format.ts';
import { isSteady } from './steady.ts';

/** One price that would start a liquidation if it moved alone. */
export interface Trigger {
  readonly asset: string;
  readonly direction: 'falls' | 'rises';
  /** How far the price can move first, as a share of today's. */
  readonly distance: bigint;
  /** The last safe price, rounded toward today's. */
  readonly price: bigint;
  /** The distance to compare it by, which is longer for an asset that follows a currency. */
  readonly reach: bigint;
}

/** Past a doubling, a rise is not a warning worth reading. */
const FAR = 2n * WAD;

/**
 * How many times farther a move is for an asset that follows a currency. A rule of thumb: enough for XLM rising 10% to
 * come before USDC falling 9%, and for USDC falling 1% to come before XLM rising 40%.
 */
const STEADY = 4n;

/** What would start a liquidation, by {@link Trigger.reach}. Empty when one is open already. */
export function triggers(loan: ValuedLoan): Trigger[] {
  const { position, prices } = loan;
  return prices
    .flatMap(({ asset, usd }): Trigger[] => {
      const point = liquidationPoint(position, asset);
      if (point.kind !== 'price' || point.multiple > FAR) return [];
      const falls = point.multiple <= WAD;
      const distance = falls ? WAD - point.multiple : point.multiple - WAD;
      return [
        {
          asset,
          direction: falls ? 'falls' : 'rises',
          distance,
          price: mulDiv(usd, point.multiple, WAD, falls ? 'up' : 'down'),
          reach: isSteady(loan, asset) ? distance * STEADY : distance,
        },
      ];
    })
    .sort(byReach);
}

export const byReach = (a: Trigger, b: Trigger): number => (a.reach < b.reach ? -1 : 1);

export type Way = Pick<Trigger, 'asset' | 'direction'>;

/** How far a price can move before liquidation, or `null` when no move that way starts one. */
export function roomFor(position: Position, { asset, direction }: Way): bigint | null {
  const point = liquidationPoint(position, asset);
  if (point.kind === 'liquidatable') return 0n;
  if (point.kind === 'unreachable') return null;
  if (direction === 'falls') return point.multiple <= WAD ? WAD - point.multiple : null;
  return point.multiple >= WAD ? point.multiple - WAD : null;
}

/** What to watch on the way back from a liquidation: the asset that weighs the most. */
export function wayBack(loan: ValuedLoan): Way {
  const { collateral, debt } = loan.position;
  const sum = (legs: readonly Leg[], asset: string) =>
    legs.reduce((all, leg) => (leg.asset === asset ? all + leg.weighted : all), 0n);
  const [heaviest] = loan.prices
    .map(({ asset }) => {
      const net = sum(collateral, asset) - sum(debt, asset);
      const weight = net < 0n ? -net : net;
      return { asset, net, weight: isSteady(loan, asset) ? weight / STEADY : weight };
    })
    .sort((a, b) => (a.weight > b.weight ? -1 : 1));
  return {
    asset: heaviest?.asset ?? '',
    direction: (heaviest?.net ?? 0n) < 0n ? 'rises' : 'falls',
  };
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
const OLD = 60 * 60;
/** Oracles leave a price that follows a currency alone for hours, because nothing happens to it. */
const OLD_WHEN_STEADY = 24 * OLD;

const EDGE = parseWad('0.05');
const CLOSE = parseWad('0.15');

/** Sums a loan up. An old price hides danger but never a danger that already shows. */
export function levelOf(loan: ValuedLoan): Level {
  const health = healthFactor(loan.position);
  if (health === null) return 'none';
  if (health < WAD) return 'open';
  const list = triggers(loan);
  const [first] = list;
  if (!first) return 'room';
  // Any asset can end it, a stablecoin too.
  const within = (share: bigint) => list.some(({ distance }) => distance < share);
  if (within(EDGE)) return 'edge';
  if (isOld(loan, first.asset)) return 'unsure';
  return within(CLOSE) ? 'close' : 'room';
}

/** Whether a price was too old, when it was read, to say how much room there is. */
export const isOld = (loan: ValuedLoan, asset: string): boolean =>
  ageAtRead(loan, asset) > (isSteady(loan, asset) ? OLD_WHEN_STEADY : OLD);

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

/**
 * The repayment that takes health from a limit to a goal, or as near as that market allows. With collateral of the
 * loan it takes more, and only a loan that holds some says how much more.
 */
export function planFrom(
  position: Position,
  plan: Plan,
  limit: bigint,
  goal: bigint,
  from: 'wallet' | 'loan' = 'wallet',
): Plan {
  const leg = legOf(position, plan);
  if (!leg || plan.kind !== 'repay' || goal <= limit) return plan;
  const way = from === 'loan' && reserveIn(position, plan.market) ? offsetToReach : repayFrom;
  const needed = way(position, plan.market, limit, goal);
  const shown = needed === null ? leg.amount : toShown(needed, decimalsOf(leg), 'up');
  return { ...plan, amount: shown > leg.amount ? leg.amount : shown };
}

/** The first thing to suggest: repaying the debt that counts the most. */
export function firstPlan(position: Position): Plan | null {
  const [largest] = [...position.debt].sort((a, b) => (a.weighted > b.weighted ? -1 : 1));
  return largest ? planFor(position, { kind: 'repay', market: largest.market }) : null;
}

/**
 * The plan that somebody is trying on a loan, or the first one to suggest. A loan can change while they think, so
 * it never repays more than what is owed by now.
 */
export function planIn(position: Position, tried: Plan | null): Plan | null {
  const leg = tried && legOf(position, tried);
  if (!tried || !leg) return firstPlan(position);
  return tried.kind === 'repay' && tried.amount > leg.amount
    ? { ...tried, amount: leg.amount }
    : tried;
}

export const applyPlan = (position: Position, { kind, market, amount }: Plan): Position =>
  kind === 'repay'
    ? withRepayment(position, market, amount)
    : withDeposit(position, market, amount);

/** A loan that cannot be judged may be as near as a close one. */
const URGENCY: Readonly<Record<Level, number>> = {
  open: 0,
  edge: 1,
  close: 2,
  unsure: 2,
  room: 3,
  none: 4,
};

/** Nearest to liquidation first. */
export function byUrgency(a: ValuedLoan, b: ValuedLoan): number {
  // Only an order, so a number is precise enough.
  const reach = (loan: ValuedLoan) => Number(triggers(loan)[0]?.reach ?? Number.MAX_SAFE_INTEGER);
  return URGENCY[levelOf(a)] - URGENCY[levelOf(b)] || reach(a) - reach(b);
}
