import { describe, expect, test } from 'bun:test';
import { createPosition, healthFactor, InvalidPositionError, parseWad } from '../src/index.ts';

const usd = (value: string, weighted: string) => ({
  amount: parseWad(value),
  value: parseWad(value),
  weighted: parseWad(weighted),
});
const xlm = { market: 'xlm', asset: 'XLM', ...usd('1000', '800') };
const usdc = { market: 'usdc', asset: 'USDC', ...usd('600', '600') };

describe('healthFactor', () => {
  test('divides weighted collateral by weighted debt, rounding down', () => {
    const position = createPosition({ collateral: [xlm], debt: [usdc] });
    expect(healthFactor(position)).toBe(1_333333333333333333n);
  });

  test('is null without debt', () => {
    expect(healthFactor(createPosition({ collateral: [xlm], debt: [] }))).toBeNull();
  });
});

describe('createPosition', () => {
  test('accepts one market as collateral and as debt', () => {
    expect(() => createPosition({ collateral: [usdc], debt: [usdc] })).not.toThrow();
  });

  test.each([
    ['a market listed twice', { collateral: [], debt: [usdc, usdc] }],
    ['a negative amount', { collateral: [{ ...xlm, value: -1n }], debt: [] }],
    ['a debt that counts for nothing', { collateral: [], debt: [{ ...usdc, weighted: 0n }] }],
  ])('refuses %s', (_, legs) => {
    expect(() => createPosition(legs)).toThrow(InvalidPositionError);
  });
});

test('a debt worth the least there can be has to count too', () => {
  const leg = { market: 'a', asset: 'a', amount: 1n, value: 1n, weighted: 0n };
  expect(() => createPosition({ collateral: [], debt: [leg] })).toThrow('must count toward health');
});
