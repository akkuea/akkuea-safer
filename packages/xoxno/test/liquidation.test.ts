import { describe, expect, test } from 'bun:test';
import { createPosition, formatWad, mulDiv, parseWad, WAD } from '@akkuea/safer-core';
import { largestLiquidation, type LiquidationTerms } from '../src/liquidation.ts';

const position = (owed: string, held: string, counted: string) => {
  const leg = (market: string, value: string, weighted: string) => ({
    market,
    asset: market,
    amount: WAD,
    value: parseWad(value),
    weighted: parseWad(weighted),
  });
  return createPosition({ collateral: [leg('A', held, counted)], debt: [leg('B', owed, owed)] });
};

/** The curve that the contract's own tests use. */
const terms = (bonus: number, growth = 10_000): LiquidationTerms => ({
  bonuses: { A: bonus },
  targetHealth: parseWad('1.1'),
  lowestHealth: parseWad('0.8'),
  growth,
});

/** From contracts/controller/tests/positions/liquidation_curve.rs in XOXNO/rs-lending-xlm. */
describe("quotes what the contract's own tests expect", () => {
  test.each([
    ['a bonus that would leave health worse', '90', '100', '45', terms(500), '90', 1111],
    ['little more than the debt', '100', '103', '92.7', terms(500), '100', 300],
    ['exactly the debt', '100', '100', '90', terms(500), '100', 0],
    ['less than the debt', '120', '100', '80', terms(500), '95.238095238095238095', 500],
    ['far less than the debt', '2', '1', '0.8', terms(500), '0.95238095238095238', 500],
    ['a repayment that reaches the target', '100', '200', '95', terms(0, 0), '24', 0],
    ['a remainder of exactly five dollars', '100', '106', '53', terms(0, 0), '95', 0],
  ])('for %s', (_, owed, held, counted, rules, repaid, bonus) => {
    const quote = largestLiquidation(position(owed, held, counted), rules);
    expect(quote.repaid).toBe(parseWad(repaid));
    expect(quote.bonus).toBe(bonus);
  });

  test('and closes a loan rather than leave dust', () => {
    const { repaid } = largestLiquidation(position('100', '104', '98.8'), terms(500));
    expect(repaid).toBe(parseWad('100'));
  });
});

/** The settings of the first group on mainnet, for XLM. */
const mainnet: LiquidationTerms = {
  bonuses: { A: 900 },
  targetHealth: parseWad('1.15'),
  lowestHealth: parseWad('0.9'),
  growth: 1500,
};

test('brings a loan that just crossed the line back to its target', () => {
  const start = position('780', '1000', '780');
  const { repaid, taken, bonus } = largestLiquidation(start, mainnet);
  // 9%, and 15% of three fifths of the way to the 28.2% that this threshold allows.
  expect(bonus).toBe(1073);
  expect(formatWad(repaid)).toBe('408.65');
  expect(formatWad(taken - repaid)).toBe('43.84');
  const counted = parseWad('780') - mulDiv(taken, parseWad('0.78'), WAD, 'down');
  const health = mulDiv(counted, WAD, parseWad('780') - repaid, 'down');
  expect(formatWad(health, 3)).toBe('1.150');
});

test('asks for more as the price keeps falling, until little is left', () => {
  const cost = (held: string, counted: string) => {
    const { repaid, taken } = largestLiquidation(position('780', held, counted), mainnet);
    return Number(formatWad(taken - repaid));
  };
  expect(cost('950', '741')).toBeGreaterThan(cost('1000', '780'));
  expect(cost('800', '624')).toBeCloseTo(19.96);
});

test('grows the bonus in full where the curve has no slope', () => {
  const flat = { ...mainnet, lowestHealth: mainnet.targetHealth, growth: 10_000 };
  expect(largestLiquidation(position('780', '1000', '780'), flat).bonus).toBe(2820);
});

test('gives no more than the base bonus past the target', () => {
  expect(largestLiquidation(position('100', '1000', '780'), mainnet).bonus).toBe(900);
});

test('takes nothing where there is nothing to take', () => {
  const nothing = { repaid: 0n, taken: 0n, bonus: 0 };
  expect(largestLiquidation(createPosition({ collateral: [], debt: [] }), mainnet)).toEqual(
    nothing,
  );
});

test('gives no bonus on collateral that does not count', () => {
  expect(largestLiquidation(position('100', '200', '0'), mainnet).bonus).toBe(0);
});
