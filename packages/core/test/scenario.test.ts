import { describe, expect, test } from 'bun:test';
import * as fc from 'fast-check';
import {
  createPosition,
  healthFactor,
  liquidationPoint,
  parseWad,
  total,
  WAD,
  withPrices,
  type Leg,
} from '../src/index.ts';
import { positions } from './arbitrary.ts';

const leg = (market: string, asset: string, value: string, weighted: string): Leg => ({
  market,
  asset,
  amount: parseWad(value),
  value: parseWad(value),
  weighted: parseWad(weighted),
});

describe('liquidationPoint', () => {
  const position = createPosition({
    collateral: [leg('a', 'XLM', '1000', '800')],
    debt: [leg('b', 'USDC', '500', '500')],
  });

  test('finds how far collateral can fall', () => {
    expect(liquidationPoint(position, 'XLM')).toEqual({
      kind: 'price',
      multiple: parseWad('0.625'),
    });
  });

  test('finds how far a borrowed asset can rise', () => {
    expect(liquidationPoint(position, 'USDC')).toEqual({
      kind: 'price',
      multiple: parseWad('1.6'),
    });
  });

  test('is unreachable for an asset the position does not hold', () => {
    expect(liquidationPoint(position, 'BTC')).toEqual({ kind: 'unreachable' });
  });

  test('is unreachable when other collateral already covers the debt', () => {
    const covered = createPosition({
      collateral: [...position.collateral, leg('c', 'EURC', '900', '700')],
      debt: position.debt,
    });
    expect(liquidationPoint(covered, 'XLM')).toEqual({ kind: 'unreachable' });
  });

  test('reports a position that is already past it', () => {
    const under = createPosition({ collateral: [], debt: position.debt });
    expect(liquidationPoint(under, 'USDC')).toEqual({ kind: 'liquidatable' });
  });

  test('is safe at the price it names, and not just past it', () => {
    fc.assert(
      fc.property(positions, fc.constantFrom('XLM', 'USDC', 'EURC', 'BTC'), (sample, asset) => {
        const point = liquidationPoint(sample, asset);
        if (point.kind !== 'price') return;

        // One part in a billion past the point, away from the current price.
        const step = point.multiple < WAD ? -(10n ** 9n) : 10n ** 9n;
        fc.pre(point.multiple + step >= 0n);
        const at = withPrices(sample, new Map([[asset, point.multiple]]));
        const past = withPrices(sample, new Map([[asset, point.multiple + step]]));

        // Each leg rounds by at most one unit when it is repriced.
        const margin = total(at.collateral, 'weighted') - total(at.debt, 'weighted');
        expect(margin).toBeGreaterThanOrEqual(-10n);
        if (point.multiple !== WAD) expect(healthFactor(past)).toBeLessThan(WAD);
      }),
    );
  });
});

describe('withPrices', () => {
  test('moves every market of an asset, on both sides', () => {
    const position = createPosition({
      collateral: [leg('a', 'XLM', '100', '75'), leg('b', 'USDC', '100', '90')],
      debt: [leg('c', 'XLM', '10', '12')],
    });
    const moved = withPrices(position, new Map([['XLM', parseWad('0.5')]]));
    expect(moved.collateral.map((l) => l.value)).toEqual([parseWad('50'), parseWad('100')]);
    expect(moved.debt.map((l) => l.weighted)).toEqual([parseWad('6')]);
  });

  test('changes nothing when no price moves', () => {
    fc.assert(
      fc.property(positions, (sample) => {
        expect(withPrices(sample, new Map())).toEqual(sample);
      }),
    );
  });
});

describe('at the very edge', () => {
  const units = (asset: string, weighted: bigint): Leg => ({
    market: asset,
    asset,
    amount: weighted,
    value: weighted,
    weighted,
  });
  const point = (collateral: Leg[], debt: Leg[], asset = 'XLM') =>
    liquidationPoint(createPosition({ collateral, debt }), asset);

  test('a health of exactly 1 is still safe, with no room left', () => {
    expect(point([units('XLM', 5n)], [units('USDC', 5n)])).toEqual({
      kind: 'price',
      multiple: WAD,
    });
    expect(point([units('XLM', 4n)], [units('USDC', 5n)])).toEqual({ kind: 'liquidatable' });
  });

  test('a price that would have to be nothing is no price', () => {
    // The rest of the collateral covers the debt by itself.
    const covered = [units('XLM', 3n), units('EURC', 5n)];
    expect(point(covered, [units('USDC', 5n)])).toEqual({ kind: 'unreachable' });
    expect(point(covered, [units('USDC', 6n)])).toEqual({
      kind: 'price',
      multiple: 333333333333333334n,
    });
    // As much of it on one side as on the other: its price changes nothing.
    expect(
      point([units('XLM', 3n), units('EURC', 5n)], [units('XLM', 3n), units('USDC', 5n)]),
    ).toEqual({ kind: 'unreachable' });
    expect(
      point([units('XLM', 2n), units('EURC', 5n)], [units('XLM', 1n), units('USDC', 6n)]),
    ).toEqual({ kind: 'price', multiple: WAD });
  });

  test('a new price rounds collateral down and debt up', () => {
    const position = createPosition({ collateral: [units('XLM', 5n)], debt: [units('BTC', 5n)] });
    const half = parseWad('0.5');
    const { collateral, debt } = withPrices(
      position,
      new Map([
        ['XLM', half],
        ['BTC', half],
      ]),
    );
    expect(collateral[0]).toMatchObject({ value: 2n, weighted: 2n });
    expect(debt[0]).toMatchObject({ value: 3n, weighted: 3n });
  });
});
