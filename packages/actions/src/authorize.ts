import { encode, type ContractCall } from '@akkuea/safer-soroban';
import { vaults } from '@akkuea/safer-xoxno';
import { Address, xdr } from '@stellar/stellar-sdk';
import type { NetTerms } from './net.ts';
import { BLEND_REQUEST, blendCall, offsetBlend, offsetXoxno, repayXoxno } from './payment.ts';

/** The same credentials, and so the same number, on another call and what it moves. */
export function carrying(
  { credentials }: xdr.SorobanAuthorizationEntry,
  call: ContractCall,
  inside: readonly ContractCall[] = [],
): xdr.SorobanAuthorizationEntry {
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
  return new xdr.SorobanAuthorizationEntry({ credentials, rootInvocation });
}

export const transfer = (asset: string, from: string, to: string, units: bigint): ContractCall => ({
  contract: asset,
  method: 'transfer',
  args: [encode.address(from), encode.address(to), encode.i128(units)],
});

/**
 * A repayment of the same debt under the number of another one, with other `units`, or one that also calls
 * off a liquidation. Stellar takes each number once, so out of all of them only one can ever pay.
 */
export function sameDebt(
  entry: xdr.SorobanAuthorizationEntry,
  { loan, owner, market, asset, from }: NetTerms,
  units: bigint,
  { stopsAuction = false } = {},
): xdr.SorobanAuthorizationEntry {
  const stop = stopsAuction ? [{ type: BLEND_REQUEST.stopAuction, asset, units: 0n }] : [];
  if (from === 'loan') {
    const offset =
      loan.protocol === 'xoxno'
        ? offsetXoxno(loan.account, owner, market, units)
        : offsetBlend(loan.pool, owner, asset, units, stop);
    return carrying(entry, offset);
  }
  const [call, vault] =
    loan.protocol === 'xoxno'
      ? [repayXoxno(loan.account, owner, market, units), vaults.testnet]
      : [
          blendCall(loan.pool, owner, [{ type: BLEND_REQUEST.repay, asset, units }, ...stop]),
          loan.pool,
        ];
  return carrying(entry, call, [transfer(asset, owner, vault, units)]);
}
