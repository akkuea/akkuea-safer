import type { Holdings, Position, Price, Rates } from '@akkuea/safer-core';
import type { LiquidationTerms } from '@akkuea/safer-xoxno/liquidation';

/** Where a loan lives, and what the protocol lets people do there now. */
export type Source =
  | { readonly protocol: 'xoxno'; readonly account: string }
  | {
      readonly protocol: 'blend';
      readonly pool: string;
      /** What Blend calls the pool, or the start and end of its address. */
      readonly name: string;
      readonly borrowing: boolean;
      readonly supplying: boolean;
    };

interface Read {
  /** Unique in a lookup, and safe in an address bar. */
  readonly id: string;
  readonly source: Source;
  readonly ledger: { readonly sequence: number; readonly closedAt: number };
  /** What to call each asset, by address. */
  readonly names: Readonly<Record<string, string>>;
}

/** A loan whose every asset has a price that the protocol accepts. */
export interface ValuedLoan extends Read {
  readonly status: 'valued';
  readonly position: Position;
  readonly prices: readonly Price[];
  /** What the protocol says, `null` without debt. Absent when it publishes no health factor. */
  readonly reportedHealth?: bigint | null;
  /** How XOXNO liquidates it. Absent on Blend, where the position says enough. */
  readonly liquidation?: LiquidationTerms;
  /** What interest adds in a year, by market. Absent when the protocol did not say in time. */
  readonly rates?: Rates;
}

/** The protocol refuses the price of `asset` now, so no health factor exists. */
export interface UnpricedLoan extends Read {
  readonly status: 'unpriced';
  readonly asset: string;
  readonly holdings: Holdings;
}

export type Loan = ValuedLoan | UnpricedLoan;

export interface Lookup {
  readonly network: 'testnet' | 'mainnet';
  readonly loans: readonly Loan[];
  /** Accounts of the address that were not read, because it has too many. */
  readonly leftOut: number;
}

/** What people can look up: an address, or an account of XOXNO by its number. */
export type Query =
  | { readonly kind: 'account'; readonly account: string }
  | { readonly kind: 'address'; readonly address: string };
