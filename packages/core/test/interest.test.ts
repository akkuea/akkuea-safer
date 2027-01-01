import { expect, test } from 'bun:test';
import {
  createPosition,
  FURTHEST_DAY,
  formatWad,
  healthFactor,
  interestOf,
  parseWad,
  type Rates,
} from '../src/index.ts';

/** A loan of 1000 against what counts for as much as `health` says. */
const loanAt = (health: string, debt = '1000') =>
  createPosition({
    collateral: [
      {
        market: 'x',
        asset: 'XLM',
        amount: parseWad('1'),
        value: parseWad(health) * 1250n,
        weighted: parseWad(health) * 1000n,
      },
    ],
    debt:
      debt === '0'
        ? []
        : [
            {
              market: 'u',
              asset: 'USDC',
              amount: parseWad(debt),
              value: parseWad(debt),
              weighted: parseWad(debt),
            },
          ],
  });
const rates = (collateral: string, debt: string): Rates => ({
  collateral: { x: parseWad(collateral) },
  debt: { u: parseWad(debt) },
});

test('counts the days until interest alone opens a loan to liquidation', () => {
  // ln(1.05) / 10% is 178.1 days, for interest that earns interest.
  expect(interestOf(loanAt('1.05'), rates('0', '0.1'))).toEqual({
    collateral: 0n,
    debt: parseWad('0.1'),
    days: 179,
  });
  // What the collateral earns gives it more time: the same over 10% - 4%, 296.8 days.
  expect(interestOf(loanAt('1.05'), rates('0.04', '0.1'))?.days).toBe(297);
});

test('is zero once it can be liquidated, and nothing when that is not in sight', () => {
  expect(interestOf(loanAt('0.99'), rates('0', '0.1'))?.days).toBe(0);
  // Exactly 1 is still safe, and a day of interest later it is not.
  expect(interestOf(loanAt('1'), rates('0', '0.1'))?.days).toBe(1);
  expect(interestOf(loanAt('1'), rates('0', '0'))?.days).toBeNull();
  expect(interestOf(loanAt('1.05'), rates('0.1', '0.04'))?.days).toBeNull();
  expect(FURTHEST_DAY).toBe(1825);
});

test('says nothing without a debt, or when a market did not say its rate', () => {
  expect(healthFactor(loanAt('1.05', '0'))).toBeNull();
  expect(interestOf(loanAt('1.05', '0'), rates('0', '0.1'))).toBeNull();
  expect(interestOf(loanAt('1.05'), { collateral: {}, debt: { u: 1n } })).toBeNull();
  expect(interestOf(loanAt('1.05'), { collateral: { x: 1n }, debt: {} })).toBeNull();
});

test('weighs each rate by how much there is of it', () => {
  const [usdc] = loanAt('1.5').debt;
  if (!usdc) throw new Error('it has a debt');
  const two = createPosition({
    collateral: [
      ...loanAt('1.5').collateral,
      // Worth nothing and earning nothing, as what a market no longer accepts.
      { market: 'z', asset: 'Z', amount: 1n, value: 0n, weighted: 0n },
    ],
    debt: [usdc, { ...usdc, market: 'e', value: usdc.value * 3n, weighted: usdc.weighted }],
  });
  const interest = interestOf(two, {
    collateral: { x: parseWad('0.02'), z: parseWad('9') },
    debt: { u: parseWad('0.08'), e: parseWad('0.04') },
  });
  expect(formatWad(interest?.debt ?? 0n, 4)).toBe('0.0500');
  expect(formatWad(interest?.collateral ?? 0n, 4)).toBe('0.0200');
});
