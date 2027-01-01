import {
  formatWad,
  lowestForOffset,
  mulDiv,
  reserveIn,
  WAD,
  type Position,
} from '@akkuea/safer-core';
import { anyLedger, type Transport } from '@akkuea/safer-soroban';
import { controllers, readLoanToValues } from '@akkuea/safer-xoxno';
import { readLoan } from './loan.ts';
import { NetError } from './net.ts';
import type { LoanId } from './payment.ts';

/** A repayment with the collateral of a loan, before anybody signs it. */
export interface Offset {
  readonly loan: LoanId;
  readonly owner: string;
  readonly market: string;
  /** In whole tokens, as a wad. */
  readonly amount: bigint;
}

/** Blend takes no collateral out of a loan that would end below this. */
const BLEND_FLOOR = 1_000010000000000000n;

/**
 * The lowest health at which the protocol would still take a repayment with the collateral of a loan, or `null` if
 * it would not take it at all, because the loan does not hold that much. The network can only be asked about today,
 * so this works it out from the loan and the settings of the protocol.
 */
export async function lowestOf(reads: Transport, offset: Offset): Promise<bigint | null> {
  const { loan, owner, market, amount } = offset;
  const { account } = await readLoan(reads, loan, owner);
  const { position } = account;
  const isOwed = position.debt.some((leg) => leg.market === market && leg.amount > 0n);
  if (!isOwed || !reserveIn(position, market)) return null;
  return lowestForOffset(position, market, amount, await lendsOf(reads, loan, position));
}

/** Refuses a net that the protocol would refuse once health is at the limit, which is when somebody needs it. */
export async function checkOffset(
  reads: Transport,
  offset: Offset,
  limit: bigint,
): Promise<bigint> {
  const lowest = await lowestOf(reads, offset);
  if (lowest === null) {
    throw new NetError('the loan does not hold that much of what it owes as collateral');
  }
  if (lowest >= limit) {
    throw new NetError(
      `the protocol would refuse it when health is below ${formatWad(lowest, 2)}. Pay more with it, or choose a higher limit`,
    );
  }
  return lowest;
}

/** What the protocol lends against each collateral of a loan. */
export async function lendsOf(
  reads: Transport,
  loan: LoanId,
  { collateral }: Position,
): Promise<ReadonlyMap<string, bigint>> {
  if (loan.protocol === 'blend') {
    return new Map(
      collateral.map(({ market, weighted }) => [
        market,
        mulDiv(weighted, WAD, BLEND_FLOOR, 'down'),
      ]),
    );
  }
  const shares = await readLoanToValues(anyLedger(reads), {
    controller: controllers.testnet,
    account: BigInt(loan.account),
  });
  return new Map(
    collateral.map(({ market, value }) => [
      market,
      mulDiv(value, shares.get(market) ?? 0n, 10_000n, 'down'),
    ]),
  );
}
