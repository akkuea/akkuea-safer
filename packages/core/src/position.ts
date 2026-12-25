import { mulDiv, WAD } from './fixed.ts';

/** One asset supplied as collateral, or one asset borrowed, in one market. */
export interface Leg {
  /**
   * Where the leg lives. Unique among the collateral legs and among the debt legs, because the same
   * asset can be borrowed in several markets of one protocol.
   */
  readonly market: string;
  /** What is priced: the asset's contract address. */
  readonly asset: string;
  /** How much of the asset, as a wad: 1.5 XLM is 1.5 whatever decimals its token uses. */
  readonly amount: bigint;
  /** Value in USD, as a wad. */
  readonly value: bigint;
  /**
   * The part of `value` that counts toward health, as a wad. For collateral the protocol takes a
   * share off, and for debt it may add one. Adapters compute it with the protocol's own rounding.
   */
  readonly weighted: bigint;
}

declare const checked: unique symbol;

/** A position whose legs have been checked. Build one with {@link createPosition}. */
export interface Position {
  readonly collateral: readonly Leg[];
  readonly debt: readonly Leg[];
  readonly [checked]: true;
}

export class InvalidPositionError extends Error {
  override readonly name = 'InvalidPositionError';
}

export function createPosition(legs: {
  collateral: readonly Leg[];
  debt: readonly Leg[];
}): Position {
  checkLegs('collateral', legs.collateral);
  checkLegs('debt', legs.debt);
  for (const leg of legs.debt) {
    if (leg.value > 0n && leg.weighted === 0n) {
      throw new InvalidPositionError(`debt ${leg.market}: a debt must count toward health`);
    }
  }
  return { collateral: legs.collateral, debt: legs.debt } as Position;
}

function checkLegs(side: string, legs: readonly Leg[]): void {
  const markets = new Set<string>();
  for (const { market, amount, value, weighted } of legs) {
    if (amount < 0n || value < 0n || weighted < 0n) {
      throw new InvalidPositionError(`${side} ${market}: negative amount`);
    }
    if (markets.has(market)) {
      throw new InvalidPositionError(`${side} ${market}: market listed twice`);
    }
    markets.add(market);
  }
}

/** Sums one field over a list of legs. */
export function total(legs: readonly Leg[], field: 'value' | 'weighted'): bigint {
  return legs.reduce((sum, leg) => sum + leg[field], 0n);
}

/**
 * Weighted collateral over weighted debt, as a wad rounded down. Below 1 the position can be
 * liquidated. Returns `null` when there is no debt, because then nothing can be liquidated.
 */
export function healthFactor(position: Position): bigint | null {
  const debt = total(position.debt, 'weighted');
  return debt === 0n ? null : mulDiv(total(position.collateral, 'weighted'), WAD, debt, 'down');
}
