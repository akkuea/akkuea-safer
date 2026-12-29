import { setTimeout as sleep } from 'node:timers/promises';
import {
  callFor,
  fallOf,
  netFromText,
  netToText,
  nextPracticeStep,
  readLoan,
  SendError,
  signNet,
  signTransaction,
  type LoanId,
  type Receipt,
  type SafetyNet,
  type Testnet,
  type UnsignedNet,
} from '@akkuea/safer-actions';
import { anyLedger, decode, encode, type ContractCall } from '@akkuea/safer-soroban';
import { Keypair } from '@stellar/stellar-sdk';

/** Somebody on testnet with a key made here, who does what a person does in the web app. */
export function createBorrower(testnet: Testnet) {
  const key = Keypair.random();
  const owner = key.publicKey();
  const sign = (payload: string) =>
    Buffer.from(key.sign(Buffer.from(payload, 'base64'))).toString('base64');
  const signHalf = (unsigned: UnsignedNet) => signNet(unsigned, sign(unsigned.payload));

  const act = async (wanted: ContractCall | { readonly trust: string }): Promise<Receipt> => {
    const { xdr, payload } = await testnet.prepare(owner, wanted);
    return testnet.submit(signTransaction(xdr, owner, sign(payload)));
  };

  return {
    owner,
    act,

    /** Opens a practice loan. Returns it, and the transaction in which it borrowed. */
    open: async (protocol: LoanId['protocol']): Promise<{ loan: LoanId; hash: string }> => {
      let hash = '';
      let failures = 0;
      for (let step = 0; step < 12; step++) {
        const next = await nextPracticeStep(testnet.reads, protocol, owner);
        if (next.step === 'done') return { loan: next.loan, hash };
        try {
          if (next.step === 'fund') await testnet.fund(owner);
          else ({ hash } = await act('call' in next ? next.call : next));
        } catch (error) {
          // XOXNO numbers its accounts, so one of two that open in the same ledger has to try again. If
          // both waited the same, they would meet again.
          if (!(error instanceof SendError) || ++failures > 5) throw error;
          await sleep(Math.random() * 6_000);
        }
      }
      throw new Error('the loan did not open');
    },

    /**
     * Repays with all that the wallet holds of what it owes. The test markets lend a limited amount, and
     * these keys are forgotten, so whatever is not repaid now stays lent for good.
     */
    settle: async (loan: LoanId): Promise<void> => {
      const { account } = await readLoan(testnet.reads, loan, owner);
      const [debt] = account.position.debt;
      if (!debt) return;
      const view = anyLedger(testnet.reads);
      const units = await view(
        { contract: debt.asset, method: 'balance', args: [encode.address(owner)] },
        decode.i128,
      );
      if (units === 0n) return;
      const { market } = debt;
      await act(await callFor(view, { kind: 'repay', loan, owner, market, units }));
    },

    /** Takes collateral out until health is low. */
    fall: async (loan: LoanId): Promise<Receipt> => {
      const fall = await fallOf(testnet.reads, loan, owner);
      if (!fall) throw new Error('the loan has no room to fall');
      return act(fall.call);
    },

    /** Signs a repayment of `units` in advance. It goes through its text, as when somebody else watches. */
    signAhead: async (
      loan: LoanId,
      units: bigint,
      { limit, ledgers }: { limit: bigint; ledgers: number },
    ): Promise<SafetyNet> => {
      const { account } = await readLoan(testnet.reads, loan, owner);
      const [debt] = account.position.debt;
      if (!debt) throw new Error('nothing is owed');
      const call = await callFor(anyLedger(testnet.reads), {
        kind: 'repay',
        loan,
        owner,
        market: debt.market,
        units,
      });
      const { auction, ...unsigned } = await testnet.prepareNet(owner, call, ledgers);
      const net = {
        limit,
        entry: await signHalf(unsigned),
        ...(auction && { auction: await signHalf(auction) }),
      };
      return netFromText(netToText(net));
    },

    cancel: async ({ entry }: SafetyNet): Promise<Receipt> =>
      testnet.sendCancel(await signHalf(testnet.prepareCancel(entry))),
  };
}

export type Borrower = ReturnType<typeof createBorrower>;
