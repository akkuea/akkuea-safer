import { describe, expect, test } from 'bun:test';
import * as fc from 'fast-check';
import {
  createPosition,
  depositToReach,
  healthFactor,
  parseWad,
  repayToReach,
  withDeposit,
  withRepayment,
  type Leg,
} from '../src/index.ts';
import { positions, targets } from './arbitrary.ts';

const leg = (market: string, amount: string, value: string, weighted: string): Leg => ({
  market,
  asset: market.split(':')[1] ?? market,
  amount: parseWad(amount),
  value: parseWad(value),
  weighted: parseWad(weighted),
});

// The same asset borrowed in two hubs, and XLM at 20 cents. Health is 800 / 760.
const hubs = createPosition({
  collateral: [leg('hub1:XLM', '5000', '1000', '800'), leg('hub1:ETC', '2', '50', '0')],
  debt: [leg('hub1:USDC', '100', '100', '100'), leg('hub2:USDC', '660', '660', '660')],
});
const target = parseWad('1.25');

describe('repayToReach', () => {
  test('works on the market it is given, not on the first one with that asset', () => {
    expect(repayToReach(hubs, 'hub2:USDC', target)).toBe(parseWad('120'));
    expect(repayToReach(hubs, 'hub1:USDC', target)).toBeNull();
  });

  test('is zero when health is already there', () => {
    expect(repayToReach(hubs, 'hub2:USDC', parseWad('1.05'))).toBe(0n);
  });

  test('is null for a market with nothing left to repay', () => {
    const settled = createPosition({
      ...hubs,
      debt: [...hubs.debt, leg('hub3:USDC', '0', '0', '0')],
    });
    expect(repayToReach(settled, 'hub3:USDC', target)).toBeNull();
  });

  test('refuses an unknown market and a target that is not safe', () => {
    expect(() => repayToReach(hubs, 'USDC', target)).toThrow(RangeError);
    expect(() => repayToReach(hubs, 'hub2:USDC', parseWad('1'))).toThrow(RangeError);
  });
});

describe('depositToReach', () => {
  test('answers in units of the asset, for the share that the protocol counts', () => {
    // 150 USD missing, at 80 cents counted for each dollar, at 20 cents for each XLM.
    expect(depositToReach(hubs, 'hub1:XLM', target)).toBe(parseWad('937.5'));
  });

  test('is null in a market that does not count as collateral', () => {
    expect(depositToReach(hubs, 'hub1:ETC', target)).toBeNull();
  });

  test('is zero when health is already there', () => {
    expect(depositToReach(hubs, 'hub1:XLM', parseWad('1.05'))).toBe(0n);
  });
});

describe('applying a remedy', () => {
  test('changes one market and leaves the rest', () => {
    const repaid = withRepayment(hubs, 'hub2:USDC', parseWad('120'));
    expect(repaid.debt.map(({ amount }) => amount)).toEqual([parseWad('100'), parseWad('540')]);
    expect(healthFactor(repaid)).toBe(target);

    const deposited = withDeposit(hubs, 'hub1:XLM', parseWad('937.5'));
    expect(deposited.collateral[0]).toMatchObject({ amount: parseWad('5937.5') });
    expect(healthFactor(deposited)).toBe(target);
  });

  test('refuses to repay more than there is', () => {
    expect(() => withRepayment(hubs, 'hub1:USDC', parseWad('100.1'))).toThrow(RangeError);
  });

  test('leaves an empty market empty, because it says nothing about the price', () => {
    const position = createPosition({ ...hubs, collateral: [leg('hub1:XLM', '0', '0', '0')] });
    expect(withDeposit(position, 'hub1:XLM', parseWad('5'))).toEqual(position);
  });
});

test('either remedy, once applied, reaches the target', () => {
  // A trillionth, for the rounding of the leg that is resized.
  const tolerance = 10n ** 6n;
  fc.assert(
    fc.property(positions, targets, ({ collateral, debt }, goal) => {
      const [firstCollateral] = collateral;
      const [firstDebt] = debt;
      if (!firstCollateral || !firstDebt) throw new Error('the generator always makes both');
      const position = createPosition({ collateral, debt });

      const deposit = depositToReach(position, firstCollateral.market, goal) ?? 0n;
      const deposited = withDeposit(position, firstCollateral.market, deposit);
      expect(healthFactor(deposited)).toBeGreaterThanOrEqual(goal - tolerance);

      const repayment = repayToReach(position, firstDebt.market, goal);
      if (repayment === null) return;
      const repaid = withRepayment(position, firstDebt.market, repayment);
      expect(healthFactor(repaid) ?? goal).toBeGreaterThanOrEqual(goal - tolerance);
    }),
  );
});

describe('to the last unit', () => {
  const units = (market: string, amount: bigint, value: bigint, weighted: bigint): Leg => ({
    market,
    asset: market,
    amount,
    value,
    weighted,
  });
  const small = createPosition({
    collateral: [units('XLM', 7n, 10n, 10n), units('ETC', 2n, 5n, 0n)],
    debt: [units('USDC', 7n, 9n, 9n)],
  });

  test('asks for a unit more and never for one less', () => {
    // 9 * 1.5 - 10 is 3.5 short. A unit repaid removes 1.5 * 9 / 7, and one added brings 10 / 7.
    expect(repayToReach(small, 'USDC', parseWad('1.5'))).toBe(2n);
    expect(depositToReach(small, 'XLM', parseWad('1.5'))).toBe(3n);
  });

  test('notices the smallest shortfall that there can be', () => {
    const even = createPosition({
      collateral: [units('XLM', 1n, 1n, 1n)],
      debt: [units('USDC', 1n, 1n, 1n)],
    });
    expect(repayToReach(even, 'USDC', parseWad('1') + 1n)).toBe(1n);
    expect(depositToReach(even, 'XLM', parseWad('1') + 1n)).toBe(1n);
  });

  test('needs nothing when health is there, also of a market that could not help', () => {
    const settled = createPosition({ ...small, debt: [...small.debt, units('EURC', 0n, 0n, 0n)] });
    expect(repayToReach(settled, 'EURC', parseWad('1.1'))).toBe(0n);
    expect(depositToReach(small, 'ETC', parseWad('1.1'))).toBe(0n);
  });

  test('can repay all of it, and not a unit more', () => {
    const alone = createPosition({ collateral: [], debt: small.debt });
    expect(repayToReach(alone, 'USDC', parseWad('1.5'))).toBe(7n);
    expect(withRepayment(small, 'USDC', 7n).debt).toEqual([units('USDC', 0n, 0n, 0n)]);
    expect(() => withRepayment(small, 'USDC', 8n)).toThrow('more than the debt');
  });

  test('rounds what is left of a debt up, and collateral down', () => {
    expect(withRepayment(small, 'USDC', 2n).debt).toEqual([units('USDC', 5n, 7n, 7n)]);
    expect(withDeposit(small, 'XLM', 1n).collateral[0]).toEqual(units('XLM', 8n, 11n, 11n));
  });
});
