import {
  createTestnet,
  fallOf,
  insisting,
  nextPracticeStep,
  SendError,
  settlementOf,
  type LoanId,
  type Testnet,
} from '@akkuea/safer-actions';
import { sleep, type ContractCall } from '@akkuea/safer-soroban';
import { hash, Keypair, TransactionBuilder } from '@stellar/stellar-sdk';
import { testnetPassphrase, type TransactionWallet } from './wallet.ts';

type Network = Pick<Testnet, 'reads' | 'fund' | 'prepare' | 'submit'>;

const TRIES = 5;
/** The most to wait before trying again. */
const PAUSE = 6_000;

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

/** A wallet with a new key, for tests on testnet. The key is lost when the program ends. */
export function practiceWallet(): TransactionWallet {
  const key = Keypair.random();
  return {
    address: key.publicKey(),
    signAuthEntry: (entry) =>
      Promise.resolve({ signedAuthEntry: toBase64(key.sign(hash(fromBase64(entry)))) }),
    signTransaction: (xdr) => {
      const transaction = TransactionBuilder.fromXdr(xdr, testnetPassphrase);
      transaction.sign(key);
      return Promise.resolve({ signedTxXdr: transaction.toXdr() });
    },
  };
}

/**
 * Loans to try things on, with free test money, on the contracts that XOXNO and Blend have on testnet. The
 * test markets lend a limited amount and everybody shares them, so give it back at the end.
 */
export function createPractice(
  testnet: Network = createTestnet(),
  { longestPause = PAUSE }: { readonly longestPause?: number } = {},
) {
  const act = async (
    wallet: TransactionWallet,
    wanted: ContractCall | { readonly trust: string },
  ): Promise<string> => {
    const { address } = wallet;
    const { xdr } = await testnet.prepare(address, wanted);
    const options = { address, networkPassphrase: testnetPassphrase };
    const { signedTxXdr } = await wallet.signTransaction(xdr, options);
    return (await testnet.submit(signedTxXdr)).hash;
  };

  return {
    /**
     * Opens a loan with a health of 1.30, or with the one of a loan that it should be like, from 1.15 to 10.
     * Safe to call again if it stopped halfway.
     */
    open: async (
      wallet: TransactionWallet,
      protocol: LoanId['protocol'],
      { health }: { readonly health?: bigint } = {},
    ): Promise<LoanId> => {
      let failures = 0;
      for (;;) {
        const next = await nextPracticeStep(testnet.reads, protocol, wallet.address, health);
        if (next.step === 'done') return next.loan;
        try {
          if (next.step === 'fund') await testnet.fund(wallet.address);
          else await act(wallet, 'call' in next ? next.call : next);
        } catch (error) {
          // XOXNO numbers its accounts, so one of two that open in the same ledger has to try again. If
          // both waited the same, they would meet again.
          if (!(error instanceof SendError) || ++failures > TRIES) throw error;
          await sleep(Math.random() * longestPause);
        }
      }
    },

    /** Takes collateral out until its health is 1.10 on XOXNO or 1.045 on Blend. Nobody can move a price. */
    fall: (wallet: TransactionWallet, loan: LoanId): Promise<string> =>
      insisting(
        async () => {
          const fall = await fallOf(testnet.reads, loan, wallet.address);
          if (!fall) throw new Error('this loan has no more room to fall');
          return act(wallet, fall.call);
        },
        { longestPause },
      ),

    /** Repays with all that the wallet has left of what it borrowed. */
    giveBack: (wallet: TransactionWallet, loan: LoanId): Promise<string | null> =>
      insisting(
        async () => {
          const call = await settlementOf(testnet.reads, loan, wallet.address);
          return call && act(wallet, call);
        },
        { longestPause },
      ),
  };
}

export type Practice = ReturnType<typeof createPractice>;
