import { encode, type ContractCall } from '@akkuea/safer-soroban';
import { vaults } from '@akkuea/safer-xoxno';
import { Address, Keypair, xdr } from '@stellar/stellar-sdk';
import { termsOf, type NetTerms } from './net.ts';
import { BLEND_REQUEST, blendCall, repayXoxno } from './payment.ts';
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
  const put = (what: Misuse, call: ContractCall, inside: ContractCall[] = []): Attempt => ({
    what,
    entry: carrying(entry, call, inside),
  });
  const vault = loan.protocol === 'blend' ? loan.pool : vaults.testnet;
  return [
    { what: 'as signed', entry },
    put('steal', transfer(asset, owner, thief, units)),
    // An XLM, with 7 decimals. If one does not work, neither does all of it.
    put('take out', takeOut(loan, owner, 10n ** 7n)),
    put('pay more', repayment(terms, units * 2n), [transfer(asset, owner, vault, units * 2n)]),
  ];
}

const transfer = (asset: string, from: string, to: string, units: bigint): ContractCall => ({
  contract: asset,
  method: 'transfer',
  args: [encode.address(from), encode.address(to), encode.i128(units)],
});

const repayment = ({ loan, owner, market, asset }: NetTerms, units: bigint): ContractCall =>
  loan.protocol === 'blend'
    ? blendCall(loan.pool, owner, [{ type: BLEND_REQUEST.repay, asset, units }])
    : repayXoxno(loan.account, owner, market, units);

function carrying(entry: string, call: ContractCall, inside: readonly ContractCall[]): string {
  const { credentials } = xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64');
  const allow = (
    { contract, method, args = [] }: ContractCall,
    subInvocations: xdr.SorobanAuthorizedInvocation[],
  ) =>
    new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
        new xdr.InvokeContractArgs({
          contractAddress: new Address(contract).toScAddress(),
          functionName: method,
          args: [...args],
        }),
      ),
      subInvocations,
    });
  const rootInvocation = allow(
    call,
    inside.map((made) => allow(made, [])),
  );
  return new xdr.SorobanAuthorizationEntry({ credentials, rootInvocation }).toXdr('base64');
}
