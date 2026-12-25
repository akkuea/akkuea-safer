import type { Position } from './position.ts';

export interface Price {
  /** The asset's contract address. */
  readonly asset: string;
  /** USD for one unit of the asset, as a wad. */
  readonly usd: bigint;
  /** When the oracle observed it, in Unix seconds. */
  readonly observedAt: number;
}

/** How much of one asset an account has or owes, which is known even without a price. */
export interface Holding {
  readonly market: string;
  /** The asset's contract address. */
  readonly asset: string;
  /** As a wad. */
  readonly amount: bigint;
}

export interface Holdings {
  readonly collateral: readonly Holding[];
  readonly debt: readonly Holding[];
}

/** One borrower on one protocol, as of one ledger. Every protocol adapter returns this. */
export interface LendingAccount {
  readonly position: Position;
  /** One price for each asset in the position. */
  readonly prices: readonly Price[];
  /**
   * The health factor that the protocol itself reports, as a wad: `null` when the account has no
   * debt, and absent when the protocol does not publish one.
   */
  readonly reportedHealth?: bigint | null;
}

/** The protocol would refuse to act on this asset's price, so no health factor exists right now. */
export class PriceUnavailableError extends Error {
  override readonly name = 'PriceUnavailableError';
  readonly asset: string;

  constructor(asset: string, reason: string) {
    super(`no usable price for ${asset}: ${reason}`);
    this.asset = asset;
  }
}
