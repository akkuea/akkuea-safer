import * as fc from 'fast-check';
import { describe, expect, it } from 'bun:test';
import {
  healthAfterShocks,
  healthFactor,
  liquidationDrop,
  planAddCollateral,
  planRepay,
  type Position,
} from '../src/index.ts';

const leg = (asset: string, wMin: number, wMax: number) =>
  fc.record({
    market: fc.constant(asset.toLowerCase()),
    asset: fc.constant(asset),
    valueUsd: fc.double({ min: 1, max: 1e7, noNaN: true }),
    weight: fc.double({ min: wMin, max: wMax, noNaN: true }),
  });

const position = fc.record({
  collateral: fc
    .array(leg('C', 0.3, 0.95), { minLength: 1, maxLength: 4 })
    .map((l) => l.map((x, i) => ({ ...x, market: `c${i}`, asset: `C${i}` }))),
  debt: fc
    .array(leg('D', 1, 1.5), { minLength: 1, maxLength: 4 })
    .map((l) => l.map((x, i) => ({ ...x, market: `d${i}`, asset: `D${i}` }))),
}) as fc.Arbitrary<Position>;

describe('properties', () => {
  it('health factor is positive and finite when there is debt', () => {
    void fc.assert(
      fc.property(position, (p) => {
        const h = healthFactor(p);
        expect(h).toBeGreaterThan(0);
        expect(Number.isFinite(h)).toBe(true);
      }),
    );
  });

  it('repaying debt never lowers health', () => {
    void fc.assert(
      fc.property(position, fc.double({ min: 1.05, max: 3, noNaN: true }), (p, target) => {
        const plan = planRepay(p, 'd0', target);
        expect(plan.healthAfter).toBeGreaterThanOrEqual(plan.healthBefore - 1e-9);
        expect(plan.amountUsd).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it('an uncapped repay plan reaches the target unless the leg is too small', () => {
    void fc.assert(
      fc.property(position, fc.double({ min: 1.05, max: 3, noNaN: true }), (p, target) => {
        const plan = planRepay(p, 'd0', target);
        if (plan.limitedBy === 'none')
          expect(plan.healthAfter).toBeGreaterThanOrEqual(target - 1e-9);
      }),
    );
  });

  it('adding collateral never lowers health', () => {
    void fc.assert(
      fc.property(position, fc.double({ min: 1.05, max: 3, noNaN: true }), (p, target) => {
        const plan = planAddCollateral(p, 'c0', target);
        expect(plan.healthAfter).toBeGreaterThanOrEqual(plan.healthBefore - 1e-9);
      }),
    );
  });

  it('a larger price drop never raises health when the asset is only collateral', () => {
    void fc.assert(
      fc.property(
        position,
        fc.double({ min: 0, max: 0.9, noNaN: true }),
        fc.double({ min: 0, max: 0.09, noNaN: true }),
        (p, a, extra) => {
          const h1 = healthAfterShocks(p, { C0: -a });
          const h2 = healthAfterShocks(p, { C0: -(a + extra) });
          expect(h2).toBeLessThanOrEqual(h1 + 1e-9);
        },
      ),
    );
  });

  it('the liquidation drop really puts health at about 1', () => {
    void fc.assert(
      fc.property(position, (p) => {
        const d = liquidationDrop(p, 'C0');
        if (d !== null && d > 0 && d < 0.9999) {
          expect(healthAfterShocks(p, { C0: -d })).toBeCloseTo(1, 6);
        }
      }),
    );
  });
});
