/**
 * A position is a set of collateral legs and debt legs, each valued in USD.
 *
 * Health factor = sum(collateral.valueUsd * collateral.weight) / sum(debt.valueUsd * debt.weight)
 *
 * - Collateral weight is the liquidation threshold (0 < weight <= 1).
 * - Debt weight is 1 when the protocol applies no debt haircut, and above 1 when it does
 *   (for example 1 / liability_factor on Blend).
 *
 * This is a model of the protocol formula, not a replacement for it. Adapters must check
 * the result against the protocol's own health factor view and flag any difference.
 */
export interface Leg {
  /**
   * Market identifier. Unique within the collateral legs and within the debt legs of a position,
   * for example hub id plus asset on XOXNO, or pool plus asset on Blend. Opaque to this package.
   * Rescue plans target a market, because the same asset can be borrowed in more than one.
   */
  market: string;
  /** Priced asset, for example a Stellar contract address. Price shocks apply by asset. */
  asset: string;
  /** Current value of the leg in USD. Must be finite and >= 0. */
  valueUsd: number;
  /** Risk weight as described above. Must be finite and > 0. */
  weight: number;
}

export interface Position {
  collateral: Leg[];
  debt: Leg[];
}

export class InvalidPositionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPositionError';
  }
}
