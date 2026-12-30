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

test('rounds against the borrower, so that the line is never past the real one', () => {
  const units = (market: string, value: bigint, weighted: bigint) => ({
    market,
    asset: market,
    amount: value,
    value,
    weighted,
  });
  const position = createPosition({
    collateral: [units('XLM', 10n * WAD, 7n * WAD), units('AQUA', 1n, 1n)],
    debt: [units('USDC', 3n * WAD, 3n * WAD)],
  });
  const [xlm, dust] = atTheLine(position).collateral;
  // Three sevenths have no end. The share goes up, and what is left of each leg goes down.
  expect(xlm).toMatchObject({ value: 4285714285714285720n, weighted: 3000000000000000004n });
  expect(dust).toMatchObject({ value: 0n, weighted: 0n });
});
