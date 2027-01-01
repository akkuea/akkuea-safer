import { formatWad, rescale, WAD, type Rounding } from '@akkuea/safer-core';

/** 1234567.8901 to 1,234,567.8901 */
const group = (decimal: string) => decimal.replace(/(?<!\..*)\B(?=(\d{3})+(?!\d))/g, ',');

const cut = (value: bigint, decimals: number, rounding: Rounding) =>
  formatWad(rescale(rescale(value, 18, decimals, rounding), decimals, 18, rounding), decimals);

/** Dollars, for a value. */
export const usd = (value: bigint): string => `$${group(cut(value, 2, 'down'))}`;

/** Dollars, for a price. Small prices need more decimals than large ones. */
export const price = (value: bigint, rounding: Rounding = 'down'): string =>
  `$${group(cut(value, value >= 100n * WAD ? 2 : 4, rounding))}`;

/** A share of one, as a percentage that never promises more than there is. */
export const percent = (share: bigint, decimals = 1): string =>
  `${group(cut(share * 100n, decimals, 'down'))}%`;

/** Health, with more decimals next to 1, where they decide. */
export function health(value: bigint, decimals = 2): string {
  const distance = value > WAD ? value - WAD : WAD - value;
  return group(formatWad(value, distance < WAD / 100n ? Math.max(4, decimals) : decimals));
}

/** The limit of a safety net: `1.10`, and `1.025` when it needs one more. */
export const limitAt = (limit: bigint): string => health(limit, 3).replace(/0$/, '');

/** How many decimals an amount deserves: a hundredth of a bitcoin is worth showing. */
export const decimalsFor = (unitPrice: bigint): number => {
  if (unitPrice >= 1000n * WAD) return 6;
  return unitPrice >= 10n * WAD ? 4 : 2;
};

export const amount = (value: bigint, decimals: number, rounding: Rounding = 'down'): string =>
  group(cut(value, decimals, rounding));

/** Rounds to what can be shown, so that what people read is what gets computed. */
export const toShown = (value: bigint, decimals: number, rounding: Rounding): bigint =>
  rescale(rescale(value, 18, decimals, rounding), decimals, 18, rounding);

/** An amount as a field shows it: no separators. */
export const plain = (value: bigint, decimals: number): string => formatWad(value, decimals);
