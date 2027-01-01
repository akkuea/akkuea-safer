import { expect, test } from 'bun:test';
import { formatWad } from '@akkuea/safer-core';
import { ratesOf } from '../src/index.ts';

const config = {
  util: 8_000_000,
  r_base: 100_000,
  r_one: 400_000,
  r_two: 2_000_000,
  r_three: 10_000_000,
};
/** A reserve that lent this share of 1000 tokens, in hundredths. */
const at = (share: bigint, modifier = 10_000_000n, backstop = 0n) => {
  const data = {
    b_rate: 10n ** 12n,
    d_rate: 2n * 10n ** 12n,
    b_supply: 1000n * 10n ** 7n,
    d_supply: 5n * share * 10n ** 7n,
    ir_mod: modifier,
  };
  const { debt, collateral } = ratesOf({ config, data }, backstop);
  return [formatWad(debt, 5), formatWad(collateral, 5)];
};

test('charges by how much of a reserve is lent, along its three stretches', () => {
  expect(at(0n)).toEqual(['0.01000', '0.00000']);
  // Half of the way to the target of 80%.
  expect(at(40n)).toEqual(['0.03000', '0.01200']);
  expect(at(80n)).toEqual(['0.05000', '0.04000']);
  // A third of the way from there to 95%.
  expect(at(85n)).toEqual(['0.11666', '0.09916']);
  expect(at(95n)).toEqual(['0.25000', '0.23750']);
  // And 40% of the last stretch.
  expect(at(97n)).toEqual(['0.65000', '0.63050']);
  expect(at(100n)).toEqual(['1.25000', '1.25000']);
  expect(at(120n)).toEqual(['1.25000', '1.25000']);
});

test('counts what the pool raised or lowered by itself, and what insures it', () => {
  expect(at(80n, 5_000_000n)).toEqual(['0.02500', '0.02000']);
  // The last stretch does not follow it.
  expect(at(100n, 5_000_000n)[0]).toBe('1.12500');
  expect(at(80n, 10_000_000n, 2_000_000n)).toEqual(['0.05000', '0.03200']);
});

test('has a rate for a reserve that nobody uses', () => {
  const data = { b_rate: 10n ** 12n, d_rate: 10n ** 12n, b_supply: 0n, d_supply: 0n };
  const empty = { config: { ...config, util: 0 }, data: { ...data, ir_mod: 10_000_000n } };
  expect(formatWad(ratesOf(empty, 0n).debt, 4)).toBe('0.0100');
});
