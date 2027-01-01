import { describe, expect, test } from 'bun:test';
import {
  createPosition,
  healthAfterOffset,
  healthFactor,
  lowestForOffset,
  offsetToReach,
  parseWad,
  reserveIn,
  withPrices,
  type Leg,
} from '../src/index.ts';

const leg = (market: string, amount: string, weight: string): Leg => {
  const value = parseWad(amount);
  return {
    market,
    asset: market,
    amount: value,
    value,
    weighted: (value * parseWad(weight)) / parseWad('1'),
  };
};
/** Owes 100 dollars, and holds 30 of them and 150 in XLM. Health is (117 + 24) / 100. */
const loan = createPosition({
  collateral: [leg('XLM', '150', '0.78'), leg('USDC', '30', '0.8')],
  debt: [leg('USDC', '100', '1')],
});
/** What XOXNO lends: 75% of the XLM, and 76% of the dollars. */
const lends = new Map([
  ['XLM', parseWad('112.5')],
  ['USDC', parseWad('22.8')],
]);
const wad = parseWad;

test('finds the collateral that could repay a debt', () => {
  expect(reserveIn(loan, 'USDC')?.amount).toBe(wad('30'));
  expect(reserveIn(loan, 'EURC')).toBeNull();
  const empty = createPosition({ collateral: [leg('USDC', '0', '0.8')], debt: loan.debt });
  expect(reserveIn(empty, 'USDC')).toBeNull();
});

describe('healthAfterOffset', () => {
  test('takes the collateral away with the debt', () => {
    expect(healthFactor(loan)).toBe(wad('1.41'));
    // (141 - 24) / 70
    expect(healthAfterOffset(loan, 'USDC', wad('30'), wad('1.41'))).toBe(1_671428571428571428n);
    // At a health of 1.20 the XLM counts for 96, so 96 / 70.
    expect(healthAfterOffset(loan, 'USDC', wad('30'), wad('1.20'))).toBe(1_371428571428571428n);
  });

  test('is null once nothing is owed', () => {
    const rich = createPosition({ collateral: [leg('USDC', '100', '0.8')], debt: loan.debt });
    expect(healthAfterOffset(rich, 'USDC', wad('100'), wad('1'))).toBeNull();
  });
});

describe('offsetToReach', () => {
  test('is what takes health from one to the other, to the last unit', () => {
    const amount = offsetToReach(loan, 'USDC', wad('1.20'), wad('1.30')) ?? 0n;
    expect(amount).toBe(wad('20'));
    expect(healthAfterOffset(loan, 'USDC', amount, wad('1.20'))).toBe(wad('1.30'));
  });

  test('is null when all of the debt is not enough, or when it would not help', () => {
    expect(offsetToReach(loan, 'USDC', wad('0.5'), wad('2'))).toBeNull();
    // A dollar that counts for 80 cents helps nobody whose goal is under 0.80.
    expect(offsetToReach(loan, 'USDC', wad('0.5'), wad('0.7'))).toBeNull();
  });

  test('refuses a goal that is no better', () => {
    expect(() => offsetToReach(loan, 'USDC', wad('1.2'), wad('1.2'))).toThrow(RangeError);
    expect(() => offsetToReach(loan, 'USDC', 0n, wad('1.2'))).toThrow(RangeError);
  });
});

describe('lowestForOffset', () => {
  test('is the health where the rest stops backing what is left', () => {
    // 70 are left, and the XLM backs them while it counts for 70 × 117 / 112.5.
    const lowest = lowestForOffset(loan, 'USDC', wad('30'), lends) ?? 0n;
    expect(lowest).toBe(wad('0.968'));
    const fall = (lowest * wad('1')) / wad('1.41');
    expect(fall).toBeLessThan(wad('1'));
    const priced = withPrices(loan, new Map([['XLM', wad('0.622223')]]));
    expect(healthFactor(priced)).toBeGreaterThanOrEqual(lowest);
  });

  test('is higher for a smaller repayment', () => {
    // 90 are left, 15.2 on the 20 dollars that stay, so the XLM has to back 74.8.
    expect(lowestForOffset(loan, 'USDC', wad('10'), lends)).toBe(wad('1.01792'));
  });

  test('is zero when what stays is enough alone, and null when nothing would do', () => {
    const rich = createPosition({
      collateral: [leg('USDC', '400', '0.8')],
      debt: [leg('USDC', '100', '1')],
    });
    expect(lowestForOffset(rich, 'USDC', wad('50'), new Map([['USDC', wad('304')]]))).toBe(0n);
    expect(lowestForOffset(rich, 'USDC', wad('50'), new Map())).toBeNull();
    expect(lowestForOffset(loan, 'USDC', wad('31'), lends)).toBeNull();
  });
});

test('needs the same asset on both sides', () => {
  expect(() => healthAfterOffset(loan, 'XLM', 1n, wad('1'))).toThrow('both hold and owe');
  expect(() => lowestForOffset(loan, 'EURC', 1n, lends)).toThrow(RangeError);
});
