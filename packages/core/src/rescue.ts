import { healthFactor, weightedCollateral, weightedDebt } from './health.js';
import { InvalidPositionError, type Position } from './types.js';

export type LimitedBy = 'none' | 'leg_value' | 'max_amount';

export interface RescuePlan {
  /** USD amount of the action. 0 when the position already meets the target. */
  amountUsd: number;
  healthBefore: number;
  /** Health factor after the action, assuming prices do not move. */
  healthAfter: number;
  /** True when the target health factor is reached. */
  reachesTarget: boolean;
  limitedBy: LimitedBy;
}

export interface PlanOptions {
  /** Upper bound on the action, for example a user-set cap. */
  maxAmountUsd?: number;
  /** Multiply the exact amount by this factor to absorb rounding and interest. Default 1.003. */
  safetyFactor?: number;
}

function checkTarget(target: number): void {
  if (!Number.isFinite(target) || target <= 1) {
    throw new InvalidPositionError('target health factor must be finite and > 1');
  }
}

/** USD of debt to repay in one market, `debtMarket`, to bring the health factor up to `target`. */
export function planRepay(
  p: Position,
  debtMarket: string,
  target: number,
  opts: PlanOptions = {},
): RescuePlan {
  checkTarget(target);
  const before = healthFactor(p);
  const leg = p.debt.find((l) => l.market === debtMarket);
  if (!leg) throw new InvalidPositionError(`no debt in market ${debtMarket}`);
  if (before >= target) {
    return {
      amountUsd: 0,
      healthBefore: before,
      healthAfter: before,
      reachesTarget: true,
      limitedBy: 'none',
    };
  }
  const safety = opts.safetyFactor ?? 1.003;
  const exact = (weightedDebt(p) - weightedCollateral(p) / target) / leg.weight;
  let amount = exact * safety;
  let limitedBy: LimitedBy = 'none';
  if (amount > leg.valueUsd) {
    amount = leg.valueUsd;
    limitedBy = 'leg_value';
  }
  if (opts.maxAmountUsd !== undefined && amount > opts.maxAmountUsd) {
    amount = Math.max(0, opts.maxAmountUsd);
    limitedBy = 'max_amount';
  }
  const after = healthFactor({
    collateral: p.collateral,
    debt: p.debt.map((l) => (l === leg ? { ...l, valueUsd: l.valueUsd - amount } : l)),
  });
  return {
    amountUsd: amount,
    healthBefore: before,
    healthAfter: after,
    reachesTarget: after >= target,
    limitedBy,
  };
}

/** USD of extra collateral in one market, `collateralMarket`, needed to bring the health factor up to `target`. */
export function planAddCollateral(
  p: Position,
  collateralMarket: string,
  target: number,
  opts: PlanOptions = {},
): RescuePlan {
  checkTarget(target);
  const before = healthFactor(p);
  const leg = p.collateral.find((l) => l.market === collateralMarket);
  if (!leg) throw new InvalidPositionError(`no collateral in market ${collateralMarket}`);
  if (before >= target) {
    return {
      amountUsd: 0,
      healthBefore: before,
      healthAfter: before,
      reachesTarget: true,
      limitedBy: 'none',
    };
  }
  const safety = opts.safetyFactor ?? 1.003;
  let amount = ((target * weightedDebt(p) - weightedCollateral(p)) / leg.weight) * safety;
  let limitedBy: LimitedBy = 'none';
  if (opts.maxAmountUsd !== undefined && amount > opts.maxAmountUsd) {
    amount = Math.max(0, opts.maxAmountUsd);
    limitedBy = 'max_amount';
  }
  const after = healthFactor({
    debt: p.debt,
    collateral: p.collateral.map((l) => (l === leg ? { ...l, valueUsd: l.valueUsd + amount } : l)),
  });
  return {
    amountUsd: amount,
    healthBefore: before,
    healthAfter: after,
    reachesTarget: after >= target,
    limitedBy,
  };
}
