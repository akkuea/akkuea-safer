import { describe, expect, it } from 'bun:test';
import {
  InvalidPositionError,
  healthAfterShocks,
  healthFactor,
  liquidationDrop,
  planAddCollateral,
  planRepay,
  type Position,
} from '../src/index.ts';

// 1000 USD of XLM at weight 0.8, 500 USD of USDC debt at weight 1 => HF 1.6
const base: Position = {
  collateral: [{ market: 'main-xlm', asset: 'XLM', valueUsd: 1000, weight: 0.8 }],
  debt: [{ market: 'main-usdc', asset: 'USDC', valueUsd: 500, weight: 1 }],
};

describe('healthFactor', () => {
  it('computes the weighted ratio', () => {
    expect(healthFactor(base)).toBeCloseTo(1.6, 10);
  });
  it('is infinite without debt', () => {
    expect(healthFactor({ collateral: base.collateral, debt: [] })).toBe(Infinity);
  });
  it('applies a debt haircut weight above 1', () => {
    const p: Position = {
      ...base,
      debt: [{ market: 'main-usdc', asset: 'USDC', valueUsd: 500, weight: 1 / 0.9 }],
    };
    expect(healthFactor(p)).toBeCloseTo(800 / (500 / 0.9), 10);
  });
  it('rejects invalid input', () => {
    expect(() =>
      healthFactor({
        collateral: [{ market: 'main-x', asset: 'X', valueUsd: -1, weight: 1 }],
        debt: [],
      }),
    ).toThrow(InvalidPositionError);
    expect(() =>
      healthFactor({
        collateral: [{ market: 'main-x', asset: 'X', valueUsd: 1, weight: 0 }],
        debt: [],
      }),
    ).toThrow(InvalidPositionError);
    expect(() =>
      healthFactor({
        collateral: [{ market: 'main-x', asset: 'X', valueUsd: NaN, weight: 1 }],
        debt: [],
      }),
    ).toThrow(InvalidPositionError);
  });
});

describe('planRepay', () => {
  const risky: Position = {
    collateral: [{ market: 'main-xlm', asset: 'XLM', valueUsd: 1000, weight: 0.8 }],
    debt: [{ market: 'main-usdc', asset: 'USDC', valueUsd: 760, weight: 1 }],
  }; // HF 1.0526
  it('returns zero when the target is already met', () => {
    const r = planRepay(base, 'main-usdc', 1.5);
    expect(r.amountUsd).toBe(0);
    expect(r.reachesTarget).toBe(true);
  });
  it('reaches the target', () => {
    const r = planRepay(risky, 'main-usdc', 1.3);
    expect(r.healthAfter).toBeGreaterThanOrEqual(1.3);
    expect(r.amountUsd).toBeCloseTo((760 - 800 / 1.3) * 1.003, 6);
    expect(r.limitedBy).toBe('none');
  });
  it('respects a user cap and reports it', () => {
    const r = planRepay(risky, 'main-usdc', 1.3, { maxAmountUsd: 20 });
    expect(r.amountUsd).toBe(20);
    expect(r.limitedBy).toBe('max_amount');
    expect(r.reachesTarget).toBe(false);
  });
  it('cannot repay more than the debt leg', () => {
    const tiny: Position = {
      collateral: [{ market: 'main-xlm', asset: 'XLM', valueUsd: 100, weight: 0.8 }],
      debt: [{ market: 'main-usdc', asset: 'USDC', valueUsd: 79, weight: 1 }],
    };
    const r = planRepay(tiny, 'main-usdc', 1_000_000);
    expect(r.amountUsd).toBe(79);
    expect(r.limitedBy).toBe('leg_value');
  });
  it('rejects bad targets and unknown assets', () => {
    expect(() => planRepay(risky, 'main-usdc', 1)).toThrow(InvalidPositionError);
    expect(() => planRepay(risky, 'main-eurc', 1.3)).toThrow(InvalidPositionError);
  });
});

describe('planAddCollateral', () => {
  const risky: Position = {
    collateral: [{ market: 'main-xlm', asset: 'XLM', valueUsd: 1000, weight: 0.8 }],
    debt: [{ market: 'main-usdc', asset: 'USDC', valueUsd: 760, weight: 1 }],
  };
  it('reaches the target', () => {
    const r = planAddCollateral(risky, 'main-xlm', 1.3);
    expect(r.healthAfter).toBeGreaterThanOrEqual(1.3);
  });
  it('returns zero when the target is already met', () => {
    expect(planAddCollateral(base, 'main-xlm', 1.5).amountUsd).toBe(0);
  });
  it('respects a user cap and reports it', () => {
    const r = planAddCollateral(risky, 'main-xlm', 1.3, { maxAmountUsd: 20 });
    expect(r.amountUsd).toBe(20);
    expect(r.limitedBy).toBe('max_amount');
    expect(r.reachesTarget).toBe(false);
  });
  it('rejects unknown markets', () => {
    expect(() => planAddCollateral(risky, 'main-btc', 1.3)).toThrow(InvalidPositionError);
  });
});

describe('the same asset in two markets', () => {
  // USDC borrowed twice: 100 USD in hub 1 and 660 USD in hub 2. HF 800 / 760 = 1.0526
  const two: Position = {
    collateral: [{ market: 'hub1-xlm', asset: 'XLM', valueUsd: 1000, weight: 0.8 }],
    debt: [
      { market: 'hub1-usdc', asset: 'USDC', valueUsd: 100, weight: 1 },
      { market: 'hub2-usdc', asset: 'USDC', valueUsd: 660, weight: 1 },
    ],
  };
  it('repays the market it is asked to, not the first one with that asset', () => {
    expect(planRepay(two, 'hub1-usdc', 1.3).limitedBy).toBe('leg_value');
    const r = planRepay(two, 'hub2-usdc', 1.3);
    expect(r.limitedBy).toBe('none');
    expect(r.amountUsd).toBeCloseTo((760 - 800 / 1.3) * 1.003, 6);
  });
  it('does not accept an asset name in place of a market', () => {
    expect(() => planRepay(two, 'USDC', 1.3)).toThrow(InvalidPositionError);
  });
  it('shocks every market of the asset', () => {
    expect(healthAfterShocks(two, { USDC: 0.1 })).toBeCloseTo(800 / 836, 10);
  });
  it('rejects a repeated or missing market', () => {
    const debt = { market: 'hub1-usdc', asset: 'USDC', valueUsd: 100, weight: 1 };
    expect(() => healthFactor({ ...two, debt: [debt, debt] })).toThrow(InvalidPositionError);
    expect(() => healthFactor({ ...two, debt: [{ ...debt, market: '' }] })).toThrow(
      InvalidPositionError,
    );
  });
  it('allows the same market as collateral and as debt', () => {
    const p: Position = {
      ...two,
      collateral: [{ market: 'hub1-usdc', asset: 'USDC', valueUsd: 1000, weight: 1 }],
    };
    expect(healthFactor(p)).toBeCloseTo(1000 / 760, 10);
  });
});

describe('stress', () => {
  it('applies shocks to the shocked asset only', () => {
    expect(healthAfterShocks(base, { XLM: -0.2 })).toBeCloseTo(1.28, 10);
    expect(healthAfterShocks(base, { BTC: -0.5 })).toBeCloseTo(1.6, 10);
  });
  it('finds the drop that liquidates', () => {
    const d = liquidationDrop(base, 'XLM');
    expect(d ?? NaN).toBeCloseTo(1 - 500 / 800, 6); // 0.375
  });
  it('returns 0 when already liquidatable', () => {
    const p: Position = {
      ...base,
      debt: [{ market: 'main-usdc', asset: 'USDC', valueUsd: 900, weight: 1 }],
    };
    expect(liquidationDrop(p, 'XLM')).toBe(0);
  });
  it('returns null when the asset cannot cause liquidation', () => {
    expect(liquidationDrop(base, 'BTC')).toBeNull();
  });
  it('handles collateral and debt in the same asset', () => {
    const same: Position = {
      collateral: [{ market: 'main-xlm', asset: 'XLM', valueUsd: 1000, weight: 0.8 }],
      debt: [{ market: 'main-xlm', asset: 'XLM', valueUsd: 500, weight: 1 }],
    };
    expect(liquidationDrop(same, 'XLM')).toBeNull();
  });
  it('rejects impossible shocks', () => {
    expect(() => healthAfterShocks(base, { XLM: -1 })).toThrow(InvalidPositionError);
  });
});
