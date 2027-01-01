import { setTimeout as sleep } from 'node:timers/promises';
import {
  callFor,
  fallOf,
  insisting,
  makeNet,
  netFromText,
  netToText,
  nextPracticeStep,
  readLoan,
  SendError,
  settlementOf,
  signNet,
  signTransaction,
  type LoanId,
  type Receipt,
  type SafetyNet,
  type Testnet,
  type UnsignedNet,
} from '@akkuea/safer-actions';
import { anyLedger, type ContractCall } from '@akkuea/safer-soroban';
import { Keypair } from '@stellar/stellar-sdk';

/** Somebody on testnet with a key made here, who does what a person does in the web app. */
export function createBorrower(testnet: Testnet) {
  const key = Keypair.random();
  const owner = key.publicKey();
  const sign = (payload: string) =>
    Buffer.from(key.sign(Buffer.from(payload, 'base64'))).toString('base64');
  const signPart = (unsigned: UnsignedNet) => signNet(unsigned, sign(unsigned.payload));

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

    /** Gives back what it borrowed. These keys are forgotten, so what is not repaid now stays lent. */
    settle: (loan: LoanId): Promise<void> =>
      insisting(async () => {
        const call = await settlementOf(testnet.reads, loan, owner);
        if (call) await act(call);
      }),

    /** Takes collateral out until health is low. */
    fall: (loan: LoanId): Promise<Receipt> =>
      insisting(async () => {
        const fall = await fallOf(testnet.reads, loan, owner);
        if (!fall) throw new Error('the loan has no room to fall');
        return act(fall.call);
      }),

    /** Signs a repayment of `units` in advance, or of a `smaller` one for a poorer wallet. It goes through its text, as when somebody else watches. */
    signAhead: async (
      loan: LoanId,
      units: bigint,
      {
        limit,
        ledgers,
        smaller = [],
        from = 'wallet',
      }: {
        limit: bigint;
        ledgers: number;
        smaller?: readonly bigint[];
        /** What pays. */
        from?: 'wallet' | 'loan';
      },
    ): Promise<SafetyNet> => {
      const { account } = await readLoan(testnet.reads, loan, owner);
      const [debt] = account.position.debt;
      if (!debt) throw new Error('nothing is owed');
      const call = await callFor(anyLedger(testnet.reads), {
        kind: from === 'loan' ? 'offset' : 'repay',
        loan,
        owner,
        market: debt.market,
        units,
      });
      const parts = await testnet.prepareNet(owner, call, ledgers, smaller);
      const net = makeNet(limit, await Promise.all(parts.map(signPart)));
      return netFromText(netToText(net));
    },

    cancel: async ({ entry }: SafetyNet): Promise<Receipt> =>
      testnet.sendCancel(await signPart(testnet.prepareCancel(entry))),
  };
}

export type Borrower = ReturnType<typeof createBorrower>;
