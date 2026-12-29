import { readBlendAccount } from '@akkuea/safer-blend';
import { healthFactor, type LendingAccount } from '@akkuea/safer-core';
import { snapshot, type LedgerInfo, type Transport } from '@akkuea/safer-soroban';
import { controllers, readXoxnoAccount } from '@akkuea/safer-xoxno';
import type { LoanId } from './payment.ts';

/** Reads a loan on testnet as its protocol sees it. */
export async function readLoan(
  reads: Transport,
  loan: LoanId,
  owner: string,
): Promise<{ readonly ledger: LedgerInfo; readonly account: LendingAccount }> {
  const { ledger, value } = await snapshot(reads, (view, at) =>
    loan.protocol === 'xoxno'
      ? readXoxnoAccount(view, { controller: controllers.testnet, account: BigInt(loan.account) })
      : readBlendAccount(view, at, { pool: loan.pool, user: owner }),
  );
  return { ledger, account: value };
}

/** The health of a loan as a wad, and `null` once nothing is owed. */
export async function readHealth(
  reads: Transport,
  loan: LoanId,
  owner: string,
): Promise<bigint | null> {
  const { account } = await readLoan(reads, loan, owner);
  return healthFactor(account.position);
}
