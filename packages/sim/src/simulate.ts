import { healthFactor, planRepay, type Position } from '@akkuea/safer-core';

export interface KeeperConfig {
  /** Act when the visible health factor is below this. */
  thresholdHf: number;
  /** Repay enough to reach this health factor. */
  targetHf: number;
  /** How often the keeper reads the position, in seconds. */
  pollIntervalSec: number;
  /** Delay between the keeper deciding and the repay landing on chain, in seconds. Rounded up to a whole step. */
  txLatencySec: number;
  /** Funds in the reserve, in USD of the debt asset. */
  reserveUsd: number;
  /** Largest single repay, in USD. */
  capPerActionUsd: number;
}

export interface SimConfig {
  /** Collateral value in USD at the starting price. */
  collateralUsd: number;
  /** Debt value in USD. The debt asset is treated as a stable unit of account. */
  debtUsd: number;
  collateralWeight: number;
  debtWeight: number;
  /** Seconds between price steps of the path. */
  dtSec: number;
  /** The protocol (and the keeper) see a new price only every this many seconds. */
  oracleIntervalSec: number;
  /** Absent means no protection. */
  keeper?: KeeperConfig;
}

export interface SimResult {
  liquidated: boolean;
  /** Step index at which the liquidation happened, or -1. */
  liquidatedAtStep: number;
  /** Lowest health factor seen by the protocol at an oracle update. */
  minOracleHf: number;
  /** Lowest health factor using the real price at every step, for information. */
  minTrueHf: number;
  actions: number;
  repaidUsd: number;
  /** True if the keeper wanted to act but a limit (cap, empty reserve) stopped it at least once. */
  limitHit: boolean;
}

function position(cfg: SimConfig, price: number, s0: number, debtUsd: number): Position {
  return {
    collateral: [
      {
        market: 'c',
        asset: 'C',
        valueUsd: (cfg.collateralUsd * price) / s0,
        weight: cfg.collateralWeight,
      },
    ],
    debt: [{ market: 'd', asset: 'D', valueUsd: debtUsd, weight: cfg.debtWeight }],
  };
}

/**
 * Replays one price path. A liquidator is assumed to act the moment the protocol's health factor,
 * computed with the last oracle price, falls below 1. The keeper only sees the same oracle price.
 */
export function simulate(cfg: SimConfig, path: readonly number[]): SimResult {
  const s0 = path[0] as number;
  const oracleEvery = Math.max(1, Math.round(cfg.oracleIntervalSec / cfg.dtSec));
  const k = cfg.keeper;
  const pollEvery = k ? Math.max(1, Math.round(k.pollIntervalSec / cfg.dtSec)) : 0;
  // Rounded up, and at least one step: a repay never lands earlier than its stated latency.
  const latencySteps = k ? Math.max(1, Math.ceil(k.txLatencySec / cfg.dtSec)) : 0;

  let debt = cfg.debtUsd;
  let oraclePrice = s0;
  let reserve = k?.reserveUsd ?? 0;
  const pending: { at: number; amount: number }[] = [];
  const res: SimResult = {
    liquidated: false,
    liquidatedAtStep: -1,
    minOracleHf: Infinity,
    minTrueHf: Infinity,
    actions: 0,
    repaidUsd: 0,
    limitHit: false,
  };

  for (let i = 0; i < path.length; i++) {
    const price = path[i] as number;
    while (pending.length > 0 && (pending[0] as { at: number }).at <= i) {
      const r = pending.shift() as { at: number; amount: number };
      const pay = Math.min(r.amount, debt);
      debt -= pay;
      res.repaidUsd += pay;
    }
    res.minTrueHf = Math.min(res.minTrueHf, healthFactor(position(cfg, price, s0, debt)));
    if (i % oracleEvery === 0) {
      oraclePrice = price;
      const hf = healthFactor(position(cfg, oraclePrice, s0, debt));
      res.minOracleHf = Math.min(res.minOracleHf, hf);
      if (hf < 1) {
        res.liquidated = true;
        res.liquidatedAtStep = i;
        return res;
      }
    }
    if (k && i % pollEvery === 0 && pending.length === 0 && debt > 0) {
      const visible = position(cfg, oraclePrice, s0, debt);
      if (healthFactor(visible) < k.thresholdHf) {
        const plan = planRepay(visible, 'd', k.targetHf, {
          maxAmountUsd: Math.min(k.capPerActionUsd, reserve),
        });
        if (plan.limitedBy !== 'none') res.limitHit = true;
        if (plan.amountUsd > 0) {
          reserve -= plan.amountUsd;
          pending.push({ at: i + latencySteps, amount: plan.amountUsd });
          res.actions += 1;
        }
      }
    }
  }
  return res;
}
