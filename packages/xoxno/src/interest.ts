import { rescale } from '@akkuea/safer-core';
import { decode, type View } from '@akkuea/safer-soroban';
import { encodeKey, type MarketKey } from './account.ts';

/** What a market charges and pays now: what a year adds to what is supplied and to what is owed, as wads. */
export async function readXoxnoRates(
  view: View,
  vault: string,
  key: MarketKey,
): Promise<{ readonly collateral: bigint; readonly debt: bigint }> {
  const ask = (method: string) =>
    view({ contract: vault, method, args: [encodeKey(key)] }, decode.i128);
  const [collateral, debt] = await Promise.all([ask('get_deposit_rate'), ask('get_borrow_rate')]);
  // It says them with 27 decimals.
  return { collateral: rescale(collateral, 27, 18, 'down'), debt: rescale(debt, 27, 18, 'up') };
}
