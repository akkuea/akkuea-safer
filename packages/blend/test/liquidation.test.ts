import { describe, expect, test } from 'bun:test';
import { costOf, createPosition, formatWad, mulDiv, parseWad, WAD } from '@akkuea/safer-core';
import { auction, costliestAuction, ledgersUntil, takenAfter } from '../src/liquidation.ts';

const leg = (market: string, value: string, factor: string, isDebt = false) => {
  const [worth, share] = [parseWad(value), parseWad(factor)];
  const weighted = isDebt ? mulDiv(worth, WAD, share, 'up') : mulDiv(worth, share, WAD, 'down');
  return { market, asset: market, amount: WAD, value: worth, weighted };
};

describe('opens the auctions that the contract opens in its own tests', () => {
  test('on everything', () => {
    // `normal_scalars`: 45% of the debt, for 30.5595329 and 1.5395739 shares. There the debt also
    // earns a few hours of interest, so the lot is $0.0018 larger.
    const position = createPosition({
      collateral: [leg('A', '200.002', '0.85'), leg('B', '21.984', '0.75')],
      debt: [leg('C', '137.5', '0.7', true)],
    });
    const quote = auction(position, { ...position, percent: 45 });
    expect(formatWad(quote?.repaid ?? 0n, 4)).toBe('61.8750');
    expect(Number(formatWad(quote?.taken ?? 0n, 6))).toBeCloseTo(74.6209, 2);
  });

  test('on part of the assets', () => {
    // `partial`: 85% of one debt, for 13.929375 shares of one collateral.
    const position = createPosition({
      collateral: [leg('A', '110', '0.85'), leg('B', '144', '0.8')],
      debt: [leg('A', '69', '0.9', true), leg('B', '104', '0.75', true)],
    });
    const offer = {
      debt: position.debt.slice(0, 1),
      collateral: position.collateral.slice(1),
      percent: 85,
    };
    const quote = auction(position, offer);
    expect(formatWad(quote?.repaid ?? 0n, 4)).toBe('58.6500');
    expect(Number(formatWad(quote?.taken ?? 0n, 6))).toBeCloseTo(66.861, 5);
  });
});

/**
 * Every loan that was auctioned in the Fixed v2.1 pool from 20 to 28 December 2026, with the share
 * of its debt and of its collateral that `new_auction` reported. All of them were in XLM against
 * dollars or euros, whose factors are 0.75 and 0.95.
 */
test.each([
  [45, 22700786n, 61851345n],
  [45, 33123269n, 90206134n],
  [44, 224223982811n, 625180662098n],
])('predicts the auction that a liquidator chose on mainnet: %i%%', (percent, lot, held) => {
  const lotShare = mulDiv(lot, WAD, held, 'down');
  // The lot says what the loan was worth, because the rest of the formula is known.
  const [counted, incentive] = [parseWad('0.7125'), parseWad('1.14375')];
  const health = (counted * incentive * BigInt(percent)) / 100n / lotShare;
  expect(health).toBeLessThan(WAD);
  expect(health).toBeGreaterThan(parseWad('0.998'));

  const value = mulDiv(health, 1000n * WAD, counted, 'down');
  const worst = costliestAuction(
    createPosition({
      collateral: [leg('A', formatWad(value, 18), '0.75')],
      debt: [leg('B', '1000', '0.95', true)],
    }),
  );
  expect(worst?.percent).toBe(percent);
  expect(formatWad(mulDiv(worst?.taken ?? 0n, WAD, value, 'down'), 6)).toBe(formatWad(lotShare, 6));
  // All of them were taken 176 or 177 ledgers later.
  expect(ledgersUntil(worst ?? { repaid: 0n, taken: 0n }, parseWad('0.01'))).toBe(177);
});

describe('refuses', () => {
  const position = createPosition({
    collateral: [leg('A', '1400', '0.75'), leg('B', '3', '0.95')],
    debt: [leg('C', '1000', '0.95', true)],
  });

  test.each([
    ['too much of the loan', 60],
    ['too little of it', 5],
    ['all of a loan that part of it would save', 100],
  ])('%s', (_, percent) => {
    expect(auction(position, { ...position, percent })).toBeNull();
  });

  test('a lot that leaves out collateral it needs', () => {
    const collateral = position.collateral.slice(1);
    expect(auction(position, { ...position, collateral, percent: 40 })).toBeNull();
  });

  test('an offer of nothing', () => {
    expect(
      auction(position, { debt: [], collateral: position.collateral, percent: 40 }),
    ).toBeNull();
    expect(
      costliestAuction(createPosition({ collateral: position.collateral, debt: [] })),
    ).toBeNull();
  });
});

test('closes a loan that part of it would not save', () => {
  const position = createPosition({
    collateral: [leg('A', '1050', '0.75')],
    debt: [leg('B', '1000', '0.95', true)],
  });
  expect(costliestAuction(position)).toMatchObject({
    percent: 100,
    repaid: parseWad('1000'),
    taken: parseWad('1050'),
  });
});

test('costs more the longer nobody takes the auction', () => {
  const quote = { repaid: parseWad('400'), taken: parseWad('460') };
  const costs = [0, 100, 200, 300, 400, 500].map((ledgers) =>
    formatWad(costOf(takenAfter(quote, ledgers)), 0),
  );
  expect(costs).toEqual(['-400', '-170', '60', '260', '460', '460']);
  // 230 of 460 is worth taking for 400 only once it is 400.
  expect(ledgersUntil(quote, 0n)).toBe(174);
  expect(ledgersUntil({ repaid: parseWad('400'), taken: parseWad('400') }, parseWad('0.01'))).toBe(
    200,
  );
  expect(ledgersUntil({ repaid: 0n, taken: 0n }, 0n)).toBe(400);
});
