import { InvalidPositionError, type Leg, type Position } from './types.ts';

function checkLeg(kind: string, leg: Leg): void {
  if (!leg.market) throw new InvalidPositionError(`${kind} ${leg.asset}: market is required`);
  if (!Number.isFinite(leg.valueUsd) || leg.valueUsd < 0) {
    throw new InvalidPositionError(`${kind} ${leg.market}: valueUsd must be finite and >= 0`);
  }
  if (!Number.isFinite(leg.weight) || leg.weight <= 0) {
    throw new InvalidPositionError(`${kind} ${leg.market}: weight must be finite and > 0`);
  }
}

function checkLegs(kind: string, legs: Leg[]): void {
  const seen = new Set<string>();
  for (const leg of legs) {
    checkLeg(kind, leg);
    if (seen.has(leg.market)) {
      throw new InvalidPositionError(`${kind} ${leg.market}: market appears more than once`);
    }
    seen.add(leg.market);
  }
}

export function validatePosition(p: Position): void {
  checkLegs('collateral', p.collateral);
  checkLegs('debt', p.debt);
}

export function weightedCollateral(p: Position): number {
  return p.collateral.reduce((s, l) => s + l.valueUsd * l.weight, 0);
}

export function weightedDebt(p: Position): number {
  return p.debt.reduce((s, l) => s + l.valueUsd * l.weight, 0);
}

/** Health factor. Infinity when there is no debt. A position is liquidatable below 1. */
export function healthFactor(p: Position): number {
  validatePosition(p);
  const wd = weightedDebt(p);
  if (wd === 0) return Number.POSITIVE_INFINITY;
  return weightedCollateral(p) / wd;
}
