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

/** An amount as a wad. More than this is no amount of anything. */
export const readAmount = (value: unknown): bigint =>
  typeof value === 'bigint' && value > 0n && value < 10n ** 36n ? value : invalid('amount');

export const readMarket = (value: unknown): string =>
  typeof value === 'string' && /^(hub\d{1,9}:)?C[A-Z2-7]{55}$/.test(value)
    ? value
    : invalid('market');

/** XOXNO writes a market as `hub1:C…`, and Blend as the asset alone. */
export const assetOf = (market: string): string => market.replace(/^hub\d+:/, '');
