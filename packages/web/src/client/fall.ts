import { mulDiv, WAD, withPrices, type Position } from '@akkuea/safer-core';
import type { ValuedLoan } from '../shared/loans.ts';
import {
  applyPlan,
  decimalsOf,
  firstPlan,
  isOld,
  levelOf,
  roomFor,
  triggers,
  wayBack,
  type Way,
} from './risk.ts';

/** A loan as a tower: one price that moves, and how far it can go before liquidation. */
export interface Fall {
  readonly position: Position;
  /** The price that moves, and which way is down for this loan. */
  readonly way: Way;
  /** The price that the position is valued at. */
  readonly usd: bigint;
  /** What is left before liquidation, as a share of that price. */
  readonly room: bigint;
  /** Names of the assets. */
  readonly names: Readonly<Record<string, string>>;
  /** The price is too old to rely on. */
  readonly old: boolean;
}

/** The tower of a loan by its nearest price, or `null` when no single price can bring it down. */
export function fallOf(loan: ValuedLoan): Fall | null {
  const level = levelOf(loan);
  if (level === 'none') return null;
  const [nearest] = triggers(loan);
  const way = level === 'open' ? wayBack(loan) : nearest;
  const quote = loan.prices.find(({ asset }) => asset === way?.asset);
  if (!way || !quote) return null;
  const { position, names } = loan;
  return {
    position,
    way: { asset: way.asset, direction: way.direction },
    usd: quote.usd,
    room: level === 'open' ? 0n : (roomFor(position, way) ?? 0n),
    names,
    old: level === 'unsure' || isOld(loan, way.asset),
  };
}

/** The price once a share of it is gone, or was added when the danger is that it rises. */
export const priceAfter = ({ usd, way }: Fall, share: bigint): bigint =>
  mulDiv(
    usd,
    way.direction === 'falls' ? WAD - share : WAD + share,
    WAD,
    way.direction === 'falls' ? 'up' : 'down',
  );

export interface Rescue {
  /** The loan after the net paid. */
  readonly fall: Fall;
  readonly amount: bigint;
  readonly decimals: number;
  /** The asset that it paid with. */
  readonly asset: string;
}

/** What a safety net does once a share of the price is gone: it repays until health is 1.5 again. */
export function rescue(fall: Fall, share: bigint): Rescue | null {
  const { way } = fall;
  const usd = priceAfter(fall, share);
  const multiple = mulDiv(usd, WAD, fall.usd, 'down');
  const position = withPrices(fall.position, new Map([[way.asset, multiple]]));
  const plan = firstPlan(position);
  const leg = position.debt.find(({ market }) => market === plan?.market);
  if (!plan || !leg) return null;
  const after = applyPlan(position, plan);
  return {
    // Without a price that can still end it, all of the price is room.
    fall: { ...fall, position: after, usd, room: roomFor(after, way) ?? WAD },
    amount: plan.amount,
    decimals: decimalsOf(leg),
    asset: leg.asset,
  };
}
