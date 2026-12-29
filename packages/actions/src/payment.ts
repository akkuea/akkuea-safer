import { controllers, readSpokeOf } from '@akkuea/safer-xoxno';
import { encode, type ContractCall, type View } from '@akkuea/safer-soroban';
import type { xdr } from '@stellar/stellar-sdk';

/** A loan, by what its protocol calls it. */
export type LoanId =
  | { readonly protocol: 'xoxno'; readonly account: string }
  | { readonly protocol: 'blend'; readonly pool: string };

/** What brings a loan away from liquidation: less debt, or more collateral. */
export interface Payment {
  readonly kind: 'repay' | 'add';
  readonly loan: LoanId;
  /** Whose loan it is, and who pays. */
  readonly owner: string;
  /** Where in the protocol, as the adapters name it. */
  readonly market: string;
  /** In the smallest units of the token. */
  readonly units: bigint;
}

/** What a pool of Blend calls each request. */
export const BLEND_REQUEST = { add: 2, take: 3, borrow: 4, repay: 5, stopAuction: 9 } as const;

/** The hub and the asset in a market of XOXNO, which is written `hub1:C…`. */
export function hubOf(market: string): { hub: number; asset: string } {
  const [, hub, asset] = /^hub(\d+):(C[A-Z2-7]{55})$/.exec(market) ?? [];
  if (hub === undefined || asset === undefined) throw new Error(`not a market of XOXNO: ${market}`);
  return { hub: Number(hub), asset };
}

export const xoxnoAmounts = (market: string, units: bigint): xdr.ScVal => {
  const { hub, asset } = hubOf(market);
  return encode.vec([
    encode.vec([
      encode.struct({ hub_id: encode.u32(hub), asset: encode.address(asset) }),
      encode.i128(units),
    ]),
  ]);
};

/** One call to a pool of Blend, in the name of one person who pays and receives. */
export function blendCall(
  pool: string,
  owner: string,
  requests: readonly { type: number; asset: string; units: bigint }[],
): ContractCall {
  const person = encode.address(owner);
  return {
    contract: pool,
    method: 'submit',
    args: [
      person,
      person,
      person,
      encode.vec(
        requests.map(({ type, asset, units }) =>
          encode.struct({
            address: encode.address(asset),
            amount: encode.i128(units),
            request_type: encode.u32(type),
          }),
        ),
      ),
    ],
  };
}

/** A repayment to a loan on XOXNO. */
export const repayXoxno = (
  account: string,
  owner: string,
  market: string,
  units: bigint,
  controller: string = controllers.testnet,
): ContractCall => ({
  contract: controller,
  method: 'repay',
  args: [encode.address(owner), encode.u64(BigInt(account)), xoxnoAmounts(market, units)],
});

/**
 * The protocol's own call for a payment. On mainnet it is only good to ask what the contract would say,
 * because nothing in this package signs or sends there.
 */
export async function callFor(
  view: View,
  payment: Payment,
  network: keyof typeof controllers = 'testnet',
): Promise<ContractCall> {
  const { kind, loan, owner, market, units } = payment;
  if (units <= 0n) throw new Error('nothing to pay');
  if (loan.protocol === 'blend') {
    return blendCall(loan.pool, owner, [{ type: BLEND_REQUEST[kind], asset: market, units }]);
  }
  const controller = controllers[network];
  const account = BigInt(loan.account);
  if (kind === 'repay') return repayXoxno(loan.account, owner, market, units, controller);
  const spoke = await readSpokeOf(view, { controller, account });
  if (spoke === null) throw new Error(`there is no account ${loan.account}`);
  return {
    contract: controller,
    method: 'supply',
    args: [
      encode.address(owner),
      encode.u64(account),
      encode.u32(spoke),
      xoxnoAmounts(market, units),
    ],
  };
}
