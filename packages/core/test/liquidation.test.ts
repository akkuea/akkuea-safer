import { expect, test } from 'bun:test';
import { atTheLine, costOf, createPosition, healthFactor, parseWad, WAD } from '../src/index.ts';

const leg = (market: string, value: string, weighted: string) => ({
  market,
  asset: market,
  amount: WAD,
  value: parseWad(value),
  weighted: parseWad(weighted),
});

test('costs what was taken beyond the debt that it paid', () => {
  expect(costOf({ repaid: parseWad('100'), taken: parseWad('109') })).toBe(parseWad('9'));
});

test('lowers all collateral alike until liquidation is about to start', () => {
  const position = createPosition({
    collateral: [leg('XLM', '100', '75'), leg('USDC', '50', '45')],
    debt: [leg('EURC', '50', '60')],
  });
  const line = atTheLine(position);
  expect(healthFactor(line)).toBe(WAD);
  expect(line.collateral.map(({ value }) => value)).toEqual([parseWad('50'), parseWad('25')]);
  expect(line.debt).toEqual(position.debt);
  expect(atTheLine(line)).toBe(line);
});
