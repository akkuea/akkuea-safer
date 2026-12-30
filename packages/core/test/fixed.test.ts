import { describe, expect, test } from 'bun:test';
import { formatWad, mulDiv, parseWad, rescale } from '../src/index.ts';

describe('mulDiv', () => {
  test('rounds once, in the direction asked', () => {
    expect(mulDiv(10n, 10n, 3n, 'down')).toBe(33n);
    expect(mulDiv(10n, 10n, 3n, 'up')).toBe(34n);
    expect(mulDiv(10n, 9n, 3n, 'up')).toBe(30n);
  });

  test('is exact where a double is not', () => {
    const large = 2n ** 127n - 1n;
    expect(mulDiv(large, large, large, 'down')).toBe(large);
  });

  test('refuses negative operands and a divisor that is not positive', () => {
    const wrong = [
      [-1n, 1n, 1n],
      [1n, -1n, 1n],
      [-1n, -1n, 1n],
      [1n, 1n, 0n],
      [1n, 1n, -1n],
    ] as const;
    for (const [a, b, divisor] of wrong) {
      expect(() => mulDiv(a, b, divisor, 'down')).toThrow('needs non-negative operands');
    }
  });

  test('takes zero and one, which are as good as any other number', () => {
    expect(mulDiv(0n, 1n, 1n, 'up')).toBe(0n);
    expect(mulDiv(1n, 0n, 1n, 'up')).toBe(0n);
  });
});

test('rescale is exact upward and rounds downward', () => {
  expect(rescale(1_2345678n, 7, 18, 'down')).toBe(1_234567800000000000n);
  expect(rescale(1_999n, 3, 0, 'down')).toBe(1n);
  expect(rescale(1_001n, 3, 0, 'up')).toBe(2n);
});

test('parseWad reads decimals and refuses anything else', () => {
  expect(parseWad('1.5')).toBe(1_500000000000000000n);
  expect(parseWad('0')).toBe(0n);
  for (const text of ['', '-1', '1.', '.5', '1e3', '1.0000000000000000001']) {
    expect(() => parseWad(text)).toThrow(RangeError);
  }
});

test('formatWad cuts instead of rounding, so 0.9999 never reads as 1.00', () => {
  expect(formatWad(parseWad('0.9999'))).toBe('0.99');
  expect(formatWad(parseWad('1234.5'), 4)).toBe('1234.5000');
  expect(formatWad(parseWad('7'), 0)).toBe('7');
  expect(formatWad(-parseWad('0.25'))).toBe('-0.25');
  expect(formatWad(0n)).toBe('0.00');
  expect(formatWad(parseWad('0.25'), 1)).toBe('0.2');
});
