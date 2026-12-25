import { expect, test } from 'bun:test';
import { healthFactor, rescale, total } from '@akkuea/safer-core';
import { toLendingAccount, type Reserve } from '../src/index.ts';

const reserve = (overrides: Partial<Reserve>): Reserve => ({
  asset: 'A',
  decimals: 7,
  collateralFactor: 7_500_000n,
  liabilityFactor: 7_500_000n,
  supplyRate: 1_000_000_000_000n,
  debtRate: 1_000_000_000_000n,
  price: 1_0000000n,
  priceObservedAt: 0,
  ...overrides,
});

/**
 * The inputs and expected totals of `test_calculate_from_positions` in the contract's own suite:
 * blend-contracts-v2 at 0bf9b74, pool/src/pool/health_factor.rs. Three reserves with different
 * decimals, factors and rates, so a rounding taken in another order or direction shows up here.
 */
test("matches the contract's own test vector to the last digit", () => {
  const { position } = toLendingAccount({
    priceDecimals: 7,
    reserves: new Map([
      [0, reserve({ asset: 'A' })],
      [
        1,
        reserve({
          asset: 'B',
          decimals: 9,
          collateralFactor: 8_500_000n,
          liabilityFactor: 8_000_000n,
          supplyRate: 1_100_000_000_000n,
          debtRate: 1_150_000_000_000n,
          price: 2_5000000n,
        }),
      ],
      [
        2,
        reserve({
          asset: 'C',
          decimals: 6,
          supplyRate: 1_001_100_000_000n,
          debtRate: 1_001_200_000_000n,
          price: 1000_0000000n,
        }),
      ],
    ]),
    collateral: new Map([
      [0, 100_1234567n],
      [2, 250_000n],
    ]),
    debt: new Map([
      [0, 1_5000000n],
      [1, 50_987_654_321n],
    ]),
  });

  const expected = (sevenDecimals: bigint) => rescale(sevenDecimals, 7, 18, 'down');
  expect(total(position.collateral, 'weighted')).toBe(expected(262_7985925n));
  expect(total(position.debt, 'weighted')).toBe(expected(185_2368828n));
  expect(total(position.collateral, 'value')).toBe(expected(350_3984567n));
  expect(total(position.debt, 'value')).toBe(expected(148_0895062n));
  // 262.7985925 / 185.2368828
  expect(rescale(healthFactor(position) ?? 0n, 18, 7, 'down')).toBe(1_4187163n);
});

test('refuses a balance in a reserve that was not read', () => {
  const state = {
    priceDecimals: 7,
    reserves: new Map(),
    debt: new Map(),
    collateral: new Map([[3, 1n]]),
  };
  expect(() => toLendingAccount(state)).toThrow('no state for reserve 3');
});
