import { healthFactor } from './health.ts';
import { InvalidPositionError, type Leg, type Position } from './types.ts';

/** Price changes as fractions per asset, for example { XLM: -0.2 } is a 20% drop. */
export type Shocks = Record<string, number>;

export function applyShocks(p: Position, shocks: Shocks): Position {
  for (const [asset, s] of Object.entries(shocks)) {
    if (!Number.isFinite(s) || s <= -1) {
      throw new InvalidPositionError(`shock for ${asset} must be finite and > -1`);
    }
  }
  const f = (l: Leg): Leg => ({
    ...l,
    valueUsd: l.valueUsd * (1 + (shocks[l.asset] ?? 0)),
  });
  return { collateral: p.collateral.map(f), debt: p.debt.map(f) };
}

export function healthAfterShocks(p: Position, shocks: Shocks): number {
  return healthFactor(applyShocks(p, shocks));
}

/**
 * The price drop of one asset (as a positive fraction, 0.3 = 30%) that takes health to 1,
 * holding every other price still. The shock applies to every leg in that asset, in every market.
 * Returns 0 if the position is already at or below 1, and null if no drop below 100% does it.
 */
export function liquidationDrop(p: Position, asset: string): number | null {
  if (healthFactor(p) <= 1) return 0;
  const hi = 0.9999;
  if (healthAfterShocks(p, { [asset]: -hi }) > 1) return null;
  let lo = 0;
  let up = hi;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + up) / 2;
    if (healthAfterShocks(p, { [asset]: -mid }) > 1) lo = mid;
    else up = mid;
  }
  return (lo + up) / 2;
}
