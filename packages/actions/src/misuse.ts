import { Keypair, xdr } from '@stellar/stellar-sdk';
import { carrying, sameDebt, transfer } from './authorize.ts';
import { termsOf } from './net.ts';
import { takeOut } from './practice.ts';

/** What somebody could want from a signature that is not theirs. */
export type Misuse =
  /** Nothing yet: the net as it was signed, to see that the question is a fair one. */
  | 'as signed'
  /** The money, in a wallet of their own. */
  | 'steal'
  /** The collateral, out of the loan. */
  | 'take out'
  /** Twice the amount, to the same debt. */
  | 'pay more';

export interface Attempt {
  readonly what: Misuse;
  /** An authorization that carries the borrower's signature, whatever it now asks for. */
  readonly entry: string;
}

/**
 * Puts the signature of a safety net on other calls, as a thief who got hold of it would. The signature
 * covers the call, so Stellar should take only the first one.
 */
export function attemptsWith(entry: string, thief = Keypair.random().publicKey()): Attempt[] {
  const terms = termsOf(entry);
  const { owner, asset, units, loan } = terms;
  const signed = xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64');
  const put = (what: Misuse, changed: xdr.SorobanAuthorizationEntry): Attempt => ({
    what,
    entry: changed.toXdr('base64'),
  });
  return [
    { what: 'as signed', entry },
    put('steal', carrying(signed, transfer(asset, owner, thief, units))),
    // An XLM, with 7 decimals. If one does not work, neither does all of it.
    put('take out', carrying(signed, takeOut(loan, owner, 10n ** 7n))),
    put('pay more', sameDebt(signed, terms, units * 2n)),
  ];
}
