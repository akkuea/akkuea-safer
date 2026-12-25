/**
 * Fixed-point arithmetic on `bigint`.
 *
 * Every amount, price and ratio in this package is an integer scaled by 10^18, called a wad:
 * `1_500000000000000000n` is 1.5. A `number` cannot hold these values without losing digits.
 */
export const WAD = 10n ** 18n;

export type Rounding = 'down' | 'up';

/** `a * b / divisor`, computed exactly and rounded once. Takes non-negative operands only. */
export function mulDiv(a: bigint, b: bigint, divisor: bigint, rounding: Rounding): bigint {
  if (a < 0n || b < 0n || divisor <= 0n) {
    throw new RangeError(`mulDiv needs non-negative operands, got ${a} * ${b} / ${divisor}`);
  }
  const product = a * b;
  const quotient = product / divisor;
  return rounding === 'up' && product % divisor !== 0n ? quotient + 1n : quotient;
}

/** Converts between decimal scales, for example 7 decimals to 18. */
export function rescale(value: bigint, from: number, to: number, rounding: Rounding): bigint {
  return to >= from
    ? value * 10n ** BigInt(to - from)
    : mulDiv(value, 1n, 10n ** BigInt(from - to), rounding);
}

/** Parses a decimal string, for example `parseWad('1.25')`. Rejects more than 18 decimals. */
export function parseWad(text: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,18}))?$/.exec(text);
  if (!match) throw new RangeError(`not a decimal with at most 18 places: "${text}"`);
  const [, whole = '', fraction = ''] = match;
  return BigInt(whole + fraction.padEnd(18, '0'));
}

/** Formats a wad with a fixed number of decimals, cut and not rounded: 0.9999 shows as 0.99. */
export function formatWad(value: bigint, decimals = 2): string {
  const digits = (value < 0n ? -value : value).toString().padStart(19, '0');
  const fraction = digits.slice(-18).slice(0, decimals);
  const sign = value < 0n ? '-' : '';
  return `${sign}${digits.slice(0, -18)}${decimals > 0 ? `.${fraction}` : ''}`;
}
