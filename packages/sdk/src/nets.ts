import {
  callFor,
  checkNet,
  checkOffset,
  createTestnet,
  DAY,
  LONGEST,
  lookAfter,
  makeNet,
  netFromText,
  netToText,
  paymentsOf,
  signNet,
  type LoanId,
  type Look,
  termsOf,
  type Testnet,
} from '@akkuea/safer-actions';
import { mulDiv, rescale, WAD } from '@akkuea/safer-core';
import { anyLedger, decode, type View } from '@akkuea/safer-soroban';
import type { Loan } from './loans.ts';
import { pause, type FollowOptions } from './safer.ts';
import { askToSign, testnetPassphrase, type TransactionWallet, type Wallet } from './wallet.ts';

/** What to sign. */
export interface Wish {
  /** The loan, as it was read on testnet. */
  readonly loan: Pick<Loan, 'source'>;
  /** Which debt, as its protocol names it: the `market` of a leg. */
  readonly market: string;
  /** How much to repay, in whole tokens, as a wad. */
  readonly amount: bigint;
  /**
   * Smaller amounts, up to three, for when the wallet holds less by then. Whoever watches sends the
   * largest one that it can pay, and none of the others works after that.
   */
  readonly orElse?: readonly bigint[];
  /** Send it when health falls below this, as a wad. */
  readonly limit: bigint;
  /**
   * What pays. `loan` is collateral of the same asset that is already in the loan, so the wallet can be empty. The
   * wallet pays unless told otherwise.
   */
  readonly from?: 'wallet' | 'loan';
  /** How long it works. A week, unless told otherwise, and 28 at most. */
  readonly days?: number;
}

/** What a safety net says, read from what was signed. */
export interface NetTerms {
  readonly loan: LoanId;
  readonly owner: string;
  readonly market: string;
  readonly asset: string;
  /** How much it repays, in whole tokens, as a wad. */
  readonly amount: bigint;
  /** What it repays instead when the wallet does not hold that, the largest first. */
  readonly orElse: readonly bigint[];
  /** What pays: the wallet of its owner, or collateral of the same asset in the loan. */
  readonly from: 'wallet' | 'loan';
  /** What its owner asked whoever watches to wait for. Nothing signs it. */
  readonly limit: bigint;
  /** The last ledger in which it works. */
  readonly expires: number;
  /** Whether it also works once a liquidation has begun, which it then calls off. */
  readonly stopsLiquidation: boolean;
}

/** What came out of one look at a loan. */
export type NetLook =
  | (Exclude<Look, { state: 'sent' | 'waiting' }> & { readonly over: boolean })
  | {
      readonly state: 'waiting';
      readonly over: false;
      readonly health: bigint | null;
      /** What the wallet could pay now, in whole tokens, as a wad. */
      readonly amount: bigint;
    }
  | {
      readonly state: 'sent';
      readonly over: true;
      readonly health: bigint;
      readonly after: bigint | null;
      /** What it repaid, in whole tokens, as a wad. */
      readonly amount: bigint;
      /** The transaction that repaid. */
      readonly hash: string;
      readonly calledOff: boolean;
    }
  /** Nobody answered this time. The next look may work. */
  | { readonly state: 'unreachable'; readonly over: false; readonly error: unknown };

/** What a safety net needs from testnet. */
type Network = Pick<
  Testnet,
  | 'reads'
  | 'prepare'
  | 'submit'
  | 'prepareNet'
  | 'prepareCancel'
  | 'rehearse'
  | 'sendNet'
  | 'sendCancel'
>;

const LONGEST_DAYS = Math.floor(LONGEST / DAY);

/**
 * Safety nets: a repayment that a borrower signs before it is needed, as one line of text that anybody can
 * keep and send, and that can do nothing else. **Testnet only.**
 */
export function createNets(testnet: Network = createTestnet()) {
  const view = anyLedger(testnet.reads);

  const wholeOf = async (asset: string, units: bigint) =>
    rescale(units, await decimalsOf(view, asset), 18, 'down');

  const look = async (net: string): Promise<NetLook> => {
    const signed = netFromText(net);
    const seen = await lookAfter(testnet, signed);
    if (seen.state !== 'sent' && seen.state !== 'waiting') {
      return { ...seen, over: seen.state === 'used' || seen.state === 'expired' };
    }
    const amount = await wholeOf(termsOf(signed.entry).asset, seen.units);
    const { state, health } = seen;
    if (state === 'waiting') return { state, over: false, health, amount };
    const { after, calledOff, receipt } = seen;
    return { state, over: true, health, after, amount, calledOff, hash: receipt.hash };
  };

  return {
    /**
     * Has a borrower sign a repayment for later. Their wallet asks once for each amount, and on Blend
     * twice. All of them carry one number, so only one can ever pay.
     */
    sign: async (
      wallet: Wallet,
      { loan, market, amount, orElse = [], limit, days = 7, from = 'wallet' }: Wish,
    ): Promise<string> => {
      if (!Number.isInteger(days) || days < 1 || days > LONGEST_DAYS) {
        throw new RangeError(`from 1 to ${LONGEST_DAYS} days, and not ${days}`);
      }
      const owner = wallet.address;
      const asset = market.replace(/^hub\d+:/, '');
      const decimals = await decimalsOf(view, asset);
      const [units = 0n, ...smaller] = [amount, ...orElse].map((each) =>
        rescale(each, 18, decimals, from === 'loan' ? 'down' : 'up'),
      );
      const id = loanIdOf(loan);
      const kind = from === 'loan' ? 'offset' : 'repay';
      const payment = { kind, loan: id, owner, market, units } as const;
      if (from === 'loan')
        await checkOffset(testnet.reads, { loan: id, owner, market, amount }, limit);
      const call = await callFor(view, payment);
      const signed: string[] = [];
      // One after another, because a wallet shows them so.
      for (const part of await testnet.prepareNet(owner, call, days * DAY, smaller)) {
        signed.push(await signNet(part, await askToSign(wallet, part)));
      }
      return netToText(makeNet(limit, signed));
    },

    /**
     * Adds some of what a loan owes to it, as collateral, so that a net can pay `from: 'loan'`. It counts for health
     * and earns interest while it waits, and it can be lost if the loan is liquidated anyway. Repaying with the same
     * money today raises health more. Returns the transaction.
     */
    reserve: async (
      wallet: TransactionWallet,
      { loan, market, amount }: Pick<Wish, 'loan' | 'market' | 'amount'>,
    ): Promise<string> => {
      const { address } = wallet;
      const decimals = await decimalsOf(view, market.replace(/^hub\d+:/, ''));
      const units = rescale(amount, 18, decimals, 'up');
      const payment = { kind: 'add', loan: loanIdOf(loan), owner: address, market, units } as const;
      const { xdr } = await testnet.prepare(address, await callFor(view, payment));
      const options = { address, networkPassphrase: testnetPassphrase };
      const { signedTxXdr } = await wallet.signTransaction(xdr, options);
      return (await testnet.submit(signedTxXdr)).hash;
    },

    /** Reads what a safety net can do, and refuses anything else than one. */
    read: async (net: string): Promise<NetTerms> => {
      const signed = netFromText(net);
      const { loan, owner, market, asset, expires, from } = checkNet(signed);
      const [amount = 0n, ...orElse] = await Promise.all(
        paymentsOf(signed).map(({ entry }) => wholeOf(asset, termsOf(entry).units)),
      );
      const { limit, auction } = signed;
      const stopsLiquidation = auction !== undefined;
      return {
        loan,
        owner,
        market,
        asset,
        amount,
        orElse,
        from,
        limit,
        expires,
        stopsLiquidation,
      };
    },

    /** Looks at the loan once, and repays if its health is below the limit. It pays the fee, on testnet. */
    look,

    /** Looks again and again, until the net was sent or is worth nothing, or somebody stops it. */
    async *watch(
      net: string,
      { every = 15_000, signal }: FollowOptions = {},
    ): AsyncGenerator<NetLook, void, void> {
      // Text that is no safety net never will be, so that is the only thing that ends it at once.
      netFromText(net);
      while (!signal?.aborted) {
        const seen = await look(net).catch((error: unknown): NetLook => ({
          state: 'unreachable',
          over: false,
          error,
        }));
        yield seen;
        if (seen.over) return;
        await pause(every, signal);
      }
    },

    /** Makes a safety net worthless, for everybody who has it. Only its owner can. Returns the transaction. */
    cancel: async (wallet: Wallet, net: string): Promise<string> => {
      const unsigned = testnet.prepareCancel(netFromText(net).entry);
      const signed = await signNet(unsigned, await askToSign(wallet, unsigned));
      return (await testnet.sendCancel(signed)).hash;
    },
  };
}

export type Nets = ReturnType<typeof createNets>;

/** A share of an amount, such as a quarter of a debt: `shareOf(debt.amount, 25)`. */
export const shareOf = (amount: bigint, percent: number): bigint =>
  mulDiv(amount, (BigInt(Math.round(percent * 100)) * WAD) / 10_000n, WAD, 'down');

const decimalsOf = (view: View, asset: string) =>
  view({ contract: asset, method: 'decimals' }, decode.u32);

const loanIdOf = ({ source }: Pick<Loan, 'source'>): LoanId =>
  source.protocol === 'xoxno'
    ? { protocol: 'xoxno', account: source.account }
    : { protocol: 'blend', pool: source.pool };
