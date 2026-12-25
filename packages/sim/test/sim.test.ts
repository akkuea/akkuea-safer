import { describe, expect, it } from 'vitest';
import {
  compare,
  generatePath,
  makeRng,
  simulate,
  type KeeperConfig,
  type SimConfig,
} from '../src/index.js';

const keeper: KeeperConfig = {
  thresholdHf: 1.3,
  targetHf: 1.5,
  pollIntervalSec: 60,
  txLatencySec: 30,
  reserveUsd: 10_000,
  capPerActionUsd: 5_000,
};
// HF at start: 1000 * 0.8 / 500 = 1.6
const base: SimConfig = {
  collateralUsd: 1000,
  debtUsd: 500,
  collateralWeight: 0.8,
  debtWeight: 1,
  dtSec: 60,
  oracleIntervalSec: 60,
  keeper,
};
const flat = (n: number, p = 1) => Array.from({ length: n + 1 }, () => p);
const ramp = (from: number, to: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);

describe('rng and paths', () => {
  it('is deterministic for a seed and differs across seeds', () => {
    const a = makeRng(7);
    const b = makeRng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    const spec = { s0: 1, annualVol: 0.8, dtSec: 300, steps: 50 };
    expect(generatePath(spec, 1)).toEqual(generatePath(spec, 1));
    expect(generatePath(spec, 1)).not.toEqual(generatePath(spec, 2));
  });
  it('starts at s0 and stays positive', () => {
    const p = generatePath(
      { s0: 2, annualVol: 1.5, dtSec: 60, steps: 500, crash: { dropFraction: 0.4, overSteps: 10 } },
      3,
    );
    expect(p[0]).toBe(2);
    expect(p.every((x) => x > 0)).toBe(true);
    expect(p).toHaveLength(501);
  });
  it('a crash lowers the final price on average', () => {
    const base = { s0: 1, annualVol: 0.3, dtSec: 300, steps: 200 };
    const avg = (crash: boolean) => {
      let s = 0;
      for (let i = 0; i < 200; i++)
        s += generatePath(
          crash ? { ...base, crash: { dropFraction: 0.3, overSteps: 5 } } : base,
          i,
        ).at(-1) as number;
      return s / 200;
    };
    expect(avg(true)).toBeLessThan(avg(false) * 0.8);
  });
});

describe('simulate', () => {
  it('does nothing on a flat price', () => {
    const r = simulate(base, flat(100));
    expect(r.liquidated).toBe(false);
    expect(r.actions).toBe(0);
    expect(r.minOracleHf).toBeCloseTo(1.6, 10);
  });
  it('liquidates an unprotected position on a slow decline', () => {
    const bare = { ...base };
    delete bare.keeper;
    const r = simulate(bare, ramp(1, 0.5, 200));
    expect(r.liquidated).toBe(true);
    expect(r.liquidatedAtStep).toBeGreaterThan(0);
  });
  it('protects the same decline when a keeper acts and the reserve is enough', () => {
    const r = simulate(base, ramp(1, 0.5, 200));
    expect(r.liquidated).toBe(false);
    expect(r.actions).toBeGreaterThan(0);
    expect(r.repaidUsd).toBeGreaterThan(0);
  });
  it('lands a repay after its latency, rounded up to whole steps', () => {
    // The price falls once, below the threshold, and falls again to a liquidation price later.
    // With HF 1.6 at the start, 0.8 gives 1.28 (act) and 0.6 gives 0.96 (liquidated if not repaid).
    const run = (dtSec: number, txLatencySec: number, dropAtStep: number) =>
      simulate(
        { ...base, dtSec, oracleIntervalSec: dtSec, keeper: { ...keeper, txLatencySec } },
        Array.from({ length: 12 }, (_, i) => (i === 0 ? 1 : i < dropAtStep ? 0.8 : 0.6)),
      );
    // 30 second steps: a decision at step 2 (first poll) with 30 s latency lands at step 3.
    expect(run(30, 30, 3).liquidated).toBe(false);
    expect(run(30, 60, 3).liquidated).toBe(true);
    expect(run(30, 60, 4).liquidated).toBe(false);
    // 45 s does not round down to one 30 s step.
    expect(run(30, 45, 3).liquidated).toBe(true);
  });
  it('cannot protect against a one-step gap below the liquidation price', () => {
    const r = simulate(base, [1, 1, 0.5, 0.5, 0.5]);
    expect(r.liquidated).toBe(true);
  });
  it('reports a limit when the reserve is too small', () => {
    const r = simulate({ ...base, keeper: { ...keeper, reserveUsd: 5 } }, ramp(1, 0.5, 200));
    expect(r.limitHit).toBe(true);
    expect(r.liquidated).toBe(true);
  });
  it('a slow oracle can make the keeper too late', () => {
    const slow = { ...base, oracleIntervalSec: 60 * 100 };
    const fast = simulate(base, ramp(1, 0.3, 200));
    const late = simulate(slow, ramp(1, 0.3, 200));
    expect(fast.liquidated).toBe(false);
    expect(late.liquidated).toBe(true);
  });
  it('never repays more than the debt', () => {
    const r = simulate(
      { ...base, keeper: { ...keeper, targetHf: 1000, capPerActionUsd: 1e9 } },
      ramp(1, 0.7, 100),
    );
    expect(r.repaidUsd).toBeLessThanOrEqual(500 + 1e-9);
  });
});

describe('compare', () => {
  const spec = {
    s0: 1,
    annualVol: 1.2,
    dtSec: 60,
    steps: 600,
    crash: { dropFraction: 0.35, overSteps: 120 },
  };
  it('is reproducible and the keeper helps on slow crashes', () => {
    const a = compare(base, spec, 200, 11);
    const b = compare(base, spec, 200, 11);
    expect(a).toEqual(b);
    expect(a.protected.liquidationRate).toBeLessThanOrEqual(a.unprotected.liquidationRate);
    expect(a.unprotected.liquidationRate).toBeGreaterThan(0);
    expect(a.avoidedShare).toBeGreaterThan(0.5);
  });
  it('requires a keeper', () => {
    const bare = { ...base };
    delete bare.keeper;
    expect(() => compare(bare, spec, 5, 1)).toThrow();
  });
  it('returns NaN avoided share when nothing would be liquidated', () => {
    const calm = { s0: 1, annualVol: 0.01, dtSec: 60, steps: 50 };
    expect(compare(base, calm, 20, 1).avoidedShare).toBeNaN();
  });
});
