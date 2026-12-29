import type { LoanId } from '@akkuea/safer-actions';
import { StrKey } from '@stellar/stellar-sdk';

/** Not a question that the pages would ask. */
export class InvalidAsk extends Error {
  override readonly name = 'InvalidAsk';
}

export const invalid = (what: string): never => {
  throw new InvalidAsk(what);
};

export const object = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

export const isAddress = (text: string): boolean =>
  StrKey.isValidEd25519PublicKey(text) || StrKey.isValidContract(text);

export function readLoanId(value: unknown): LoanId {
  const { protocol, account, pool } = object(value);
  if (protocol === 'xoxno' && typeof account === 'string' && /^\d{1,10}$/.test(account)) {
    return { protocol, account };
  }
  if (protocol === 'blend' && typeof pool === 'string' && StrKey.isValidContract(pool)) {
    return { protocol, pool };
  }
  return invalid('loan');
}
