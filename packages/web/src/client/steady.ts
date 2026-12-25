import { parseWad, type Price } from '@akkuea/safer-core';
import type { ValuedLoan } from '../shared/loans.ts';

const between = (least: string, most: string) => ({ least: parseWad(least), most: parseWad(most) });
const DOLLAR = between('0.97', '1.03');
const EURO = between('0.95', '1.25');
/** Shares of funds that hold short US debt. Their price only climbs, as interest comes in. */
const TREASURY = between('1', '1.3');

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
  ['USDY', TREASURY],
  ['USTRY', TREASURY],
  ['deJTRSY', TREASURY],
]);

/** Whether an asset of a loan barely moves. One that lost its currency is not steady any more. */
export function isSteady({ names, prices }: ValuedLoan, asset: string): boolean {
  const range = FOLLOWS.get(names[asset] ?? '');
  const price = prices.find((quote: Price) => quote.asset === asset);
  return !!range && !!price && price.usd >= range.least && price.usd <= range.most;
}
