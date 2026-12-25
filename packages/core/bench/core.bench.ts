import { describe, it } from 'vitest';
import { healthFactor, liquidationDrop, planRepay, type Position } from '../src/index.js';

const small: Position = {
  collateral: [{ market: 'main-xlm', asset: 'XLM', valueUsd: 1000, weight: 0.8 }],
  debt: [{ market: 'main-usdc', asset: 'USDC', valueUsd: 700, weight: 1 }],
};
const wide: Position = {
  collateral: Array.from({ length: 12 }, (_, i) => ({
    market: `c${i}`,
    asset: `C${i}`,
    valueUsd: 500 + i,
    weight: 0.75,
  })),
  debt: Array.from({ length: 12 }, (_, i) => ({
    market: `d${i}`,
    asset: `D${i}`,
    valueUsd: 300 + i,
    weight: 1.1,
  })),
};

describe('core math', () => {
  it('runs each operation', async ({ bench }) => {
    await bench.compare(
      bench('healthFactor, 1 and 1 legs', () => void healthFactor(small)),
      bench('healthFactor, 12 and 12 legs', () => void healthFactor(wide)),
      bench('planRepay', () => void planRepay(small, 'main-usdc', 1.4)),
      bench('liquidationDrop (bisection)', () => void liquidationDrop(small, 'XLM')),
    );
  });
});
