import type { LoanId } from '@akkuea/safer-actions';

/** Asks to compare one loan with its contract, now. */
export interface CheckAsk {
  readonly network: 'testnet' | 'mainnet';
  readonly loan: LoanId;
  /** Whose loan it is. Blend needs it, and an account of XOXNO has a number. */
  readonly owner: string | null;
}

/** What the contract said, and what Safer had said before asking. */
export type Check = { readonly ledger: number } & (
  | {
      readonly protocol: 'xoxno';
      readonly safer: bigint;
      readonly contract: bigint;
    }
  | {
      readonly protocol: 'blend';
      readonly action: 'borrow' | 'withdraw';
      /** What to call the token. */
      readonly asset: string;
      readonly decimals: number;
      /** The most that the pool should let out, by our arithmetic, in the smallest units. */
      readonly limit: bigint;
      readonly atLimit: PoolAnswer;
      readonly pastLimit: PoolAnswer;
    }
  /** The loan leaves nothing to ask the contract about. */
  | { readonly protocol: 'none' }
);

export type PoolAnswer = 'allowed' | 'refused' | 'unclear';

/** Whether the contract agrees with Safer, or `null` when its answer says nothing about that. */
export function agrees(check: Check): boolean | null {
  if (check.protocol === 'none') return null;
  if (check.protocol === 'xoxno') return check.safer === check.contract;
  const { atLimit, pastLimit } = check;
  if (atLimit === 'refused' || pastLimit === 'allowed') return false;
  return atLimit === 'allowed' && pastLimit === 'refused' ? true : null;
}
