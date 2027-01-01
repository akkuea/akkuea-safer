import { expect, test } from 'bun:test';
import {
  createPosition,
  healthFactor,
  parseWad,
  withPrices,
  withRepayment,
} from '@akkuea/safer-core';
import year from '../data/xlm.json';
import { backtest, fellWithin, follow, report } from '../src/backtest.ts';
import { FELL } from '../../web/src/client/history.ts';

const net = { limit: 1.1, share: 0.25 };

test('a loan that never comes near its limit needs nothing', () => {
  expect(follow([100, 95, 120], 1.3, net)).toEqual({
    without: false,
    withNet: false,
    paid: false,
    paidFirst: false,
  });
});

test('a net pays one price late, and that is in time when the price falls slowly', () => {
  expect(follow([100, 83, 80, 75], 1.3, net)).toEqual({
    without: true,
    withNet: false,
    paid: true,
    paidFirst: false,
  });
});

test('a net is worth nothing when the price jumps over the limit', () => {
  // Below 1 at once, and whoever liquidates gets there first.
  expect(follow([100, 70, 90], 1.3, net)).toMatchObject({ without: true, withNet: true });
  // It saw the limit, and the next price was already too low.
  expect(follow([100, 83, 70], 1.3, net)).toMatchObject({ withNet: true, paidFirst: false });
});

test('a net that paid may still not be enough', () => {
  expect(follow([100, 83, 80, 50], 1.3, net)).toMatchObject({ withNet: true, paidFirst: true });
});

test('a net does nothing between two looks', () => {
  const falling = [100, 83, 80, 75];
  expect(follow(falling, 1.3, net, { every: 4, first: 1 })).toMatchObject({ withNet: false });
  // At the first look all was well, and at the next one it was late.
  expect(follow(falling, 1.3, net, { every: 3, first: 0 })).toMatchObject({ withNet: true });
});

test('opens a loan a day, for as long as there are 28 days to follow', () => {
  const days = Array.from({ length: 30 }, (_, day) => 100 - day);
  const { loans, without } = backtest({ from: 0, step: 86_400, prices: days }, 1.1, net);
  expect([loans, without]).toEqual([3, 3]);
});

test('health moves as in the math of a real loan', () => {
  const [xlm, usdc] = ['XLM', 'USDC'];
  const loan = createPosition({
    collateral: [
      {
        market: xlm,
        asset: xlm,
        amount: parseWad('5000'),
        value: parseWad('1000'),
        weighted: parseWad('780'),
      },
    ],
    debt: [
      {
        market: usdc,
        asset: usdc,
        amount: parseWad('600'),
        value: parseWad('600'),
        weighted: parseWad('600'),
      },
    ],
  });
  // 1.3, and the price times 0.76 makes it less than 1. A quarter less debt brings it back above.
  const fallen = withPrices(loan, new Map([[xlm, parseWad('0.76')]]));
  const repaid = withRepayment(fallen, usdc, parseWad('150'));
  expect([loan, fallen, repaid].map(healthFactor)).toEqual(
    ['1.3', '0.988', '1.317333333333333333'].map(parseWad),
  );
  expect(follow([100, 76], 1.3, net)).toMatchObject({ without: true, paidFirst: false });
});

test('counts the days from which a price fell that far', () => {
  // Two prices a day. From the first day it falls by half, and from the second it only rises.
  const prices = [10, 5, 10, 20, 30];
  const fell = fellWithin(prices, 1, { perDay: 2 });
  expect([fell[0], fell[50]]).toEqual([2, 1]);
});

test('the web app says what the prices of the year say', () => {
  const longest = (falls: readonly number[]) =>
    falls.slice(0, falls.lastIndexOf(falls.findLast(Boolean) ?? 0) + 1);
  expect(longest(fellWithin(year.prices, 7))).toEqual([...FELL.week]);
  expect(longest(fellWithin(year.prices, 28))).toEqual([...FELL.month]);
});

test('the year is whole, and says what the documentation says', () => {
  expect(year.prices).toHaveLength(360 * 96);
  expect(year.prices.every((price) => price > 0)).toBe(true);
  const lines = report(year);
  expect(lines[0]).toContain('2026-01-04 to 2026-12-30');
  expect(lines).toContain(
    'Health 1.30, net of 25% below 1.10: of 333 loans, 82 could be liquidated, and 0 with the net. It paid in 149. The same money on the first day leaves 0.',
  );
  expect(lines).toContain(
    'Health 1.20, net of 25% below 1.10: of 333 loans, 134 could be liquidated, and 8 with the net. It paid in 232. The same money on the first day leaves 8.',
  );
  expect(lines).toContain(
    'Health 1.30, below 1.10: 0 every 6 hours, 0 to 2 every 12 hours, 0 to 10 every 24 hours.',
  );
  expect(lines).toContain(
    'Health 1.30, below 1.05: 5 to 9 every 6 hours, 13 to 26 every 12 hours, 20 to 40 every 24 hours.',
  );
}, 60_000);
