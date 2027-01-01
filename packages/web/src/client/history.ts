import { WAD } from '@akkuea/safer-core';

/**
 * From how many days of 2026 the price of XLM fell by at least each share, in hundredths, at some moment of the
 * week or the four weeks that followed. The first number is how many days there are. `bun run backtest` has the
 * prices, and a test there counts them again.
 */
export const FELL = {
  week: [
    353, 328, 304, 275, 253, 221, 184, 157, 133, 109, 89, 73, 59, 47, 38, 32, 30, 25, 23, 18, 13, 9,
    7, 6, 5, 5, 4, 4, 2,
  ],
  month: [
    332, 322, 313, 296, 286, 272, 258, 252, 239, 224, 215, 201, 184, 174, 161, 150, 142, 132, 121,
    116, 112, 103, 92, 83, 79, 73, 65, 58, 51, 40, 35, 31, 26, 22, 18, 11, 10, 9, 7, 3, 2, 1,
  ],
} as const;

/** How often something happened, out of how many times it could have. */
export type Often = readonly [times: number, of: number];

/** How often XLM fell as far as `distance`, a share, within a week and within four. */
export function howOften(distance: bigint): { readonly week: Often; readonly month: Often } {
  // A fall a hair smaller than it does not count.
  const share = Number((distance * 100n + WAD - 1n) / WAD);
  const count = (falls: readonly number[]): Often => [falls[share] ?? 0, falls[0] ?? 0];
  return { week: count(FELL.week), month: count(FELL.month) };
}
