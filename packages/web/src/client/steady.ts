import { parseWad, type Price } from '@akkuea/safer-core';
import type { ValuedLoan } from '../shared/loans.ts';

const between = (least: string, most: string) => ({ least: parseWad(least), most: parseWad(most) });
const DOLLAR = between('0.97', '1.03');
const EURO = between('0.95', '1.25');
/** Dollars that earn interest, so that their price climbs slowly. */
const EARNING = between('1', '1.4');
/** Shares of a pool with one of those on one side and dollars on the other. */
const EARNING_POOL = between('2', '2.6');

/**
 * The assets of the markets we read that follow a currency, and the prices at which each still
 * does. A new one has to be added here, and until then it counts as any other asset.
 */
const FOLLOWS: ReadonlyMap<string, typeof DOLLAR> = new Map([
  ['USDC', DOLLAR],
  ['PYUSD', DOLLAR],
  ['USDT0', DOLLAR],
  ['USST', DOLLAR],
  ['USDE', DOLLAR],
  ['PYUSD-USDC LP', DOLLAR],
  ['EURC', EURO],
  ['USDY', EARNING],
  ['USTRY', EARNING],
  ['deJTRSY', EARNING],
  ['SUSDE', EARNING],
  ['USDY-USDC LP', EARNING_POOL],
  ['USTRY-USDC LP', EARNING_POOL],
]);

/** Whether an asset of a loan barely moves. One that lost its currency is not steady any more. */
export function isSteady({ names, prices }: ValuedLoan, asset: string): boolean {
  const range = FOLLOWS.get(names[asset] ?? '');
  const price = prices.find((quote: Price) => quote.asset === asset);
  return !!range && !!price && price.usd >= range.least && price.usd <= range.most;
}
