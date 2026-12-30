export type { Loan, Lookup, Source, UnpricedLoan, ValuedLoan } from '@akkuea/safer';

/** Why there is no answer. */
export type Failure =
  /** Not an address or an account number. */
  | 'invalid'
  /** Safer is answering too many people. */
  | 'busy'
  /** The network did not answer, or not in time. */
  | 'unreachable';
