import {
  callFor,
  checkNet,
  createTestnet,
  DAY,
  LONGEST,
  lookAfter,
  netFromText,
  netToText,
  signNet,
  type LoanId,
  type Look,
  type Testnet,
} from '@akkuea/safer-actions';
import { mulDiv, rescale, WAD } from '@akkuea/safer-core';
import { anyLedger, decode, type View } from '@akkuea/safer-soroban';
import type { Loan } from './loans.ts';
import { pause, type FollowOptions } from './safer.ts';
import { askToSign, type Wallet } from './wallet.ts';

/** What to sign. */
export interface Wish {
  /** The loan, as it was read on testnet. */
  readonly loan: Pick<Loan, 'source'>;
  /** Which debt, as its protocol names it: the `market` of a leg. */
  readonly market: string;
  /** How much to repay, in whole tokens, as a wad. */
  readonly amount: bigint;
  /** Send it when health falls below this, as a wad. */
  readonly limit: bigint;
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
  /** What its owner asked whoever watches to wait for. Nothing signs it. */
  readonly limit: bigint;
  /** The first ledger in which it no longer works. */
  readonly expires: number;
  /** Whether it also works once a liquidation has begun, which it then calls off. */
  readonly stopsLiquidation: boolean;
}

/** What came out of one look at a loan. */
export type NetLook =
  | (Exclude<Look, { state: 'sent' }> & { readonly over: boolean })
  | {
      readonly state: 'sent';
      readonly over: true;
      readonly health: bigint;
      readonly after: bigint | null;
      /** The transaction that repaid. */
      readonly hash: string;
      readonly calledOff: boolean;
    }
  /** Nobody answered this time. The next look may work. */
  | { readonly state: 'unreachable'; readonly over: false; readonly error: unknown };

/** What a safety net needs from testnet. */
type Network = Pick<
  Testnet,
  'reads' | 'prepareNet' | 'prepareCancel' | 'rehearse' | 'sendNet' | 'sendCancel'
>;

const LONGEST_DAYS = Math.floor(LONGEST / DAY);

/**
 * Safety nets: a repayment that a borrower signs before it is needed, as one line of text that anybody can
 * keep and send, and that can do nothing else. **Testnet only.**
 */
export function createNets(testnet: Network = createTestnet()) {
  const view = anyLedger(testnet.reads);

  const look = async (net: string): Promise<NetLook> => {
    const seen = await lookAfter(testnet, netFromText(net));
    if (seen.state !== 'sent') {
      return { ...seen, over: seen.state === 'used' || seen.state === 'expired' };
    }
    const { state, health, after, calledOff, receipt } = seen;
    return { state, over: true, health, after, calledOff, hash: receipt.hash };
  };

  return {
    /** Has a borrower sign a repayment for later. On Blend their wallet asks twice, and only one can pay. */
    sign: async (
      wallet: Wallet,
      { loan, market, amount, limit, days = 7 }: Wish,
    ): Promise<string> => {
      if (!Number.isInteger(days) || days < 1 || days > LONGEST_DAYS) {
        throw new RangeError(`from 1 to ${LONGEST_DAYS} days, and not ${days}`);
      }
      const owner = wallet.address;
      const asset = market.replace(/^hub\d+:/, '');
      const units = rescale(amount, 18, await decimalsOf(view, asset), 'up');
      const payment = { kind: 'repay', loan: loanIdOf(loan), owner, market, units } as const;
      const call = await callFor(view, payment);
      const { auction, ...plain } = await testnet.prepareNet(owner, call, days * DAY);
      const net = {
        limit,
        entry: await signNet(plain, await askToSign(wallet, plain)),
        ...(auction && { auction: await signNet(auction, await askToSign(wallet, auction)) }),
      };
      checkNet(net);
      return netToText(net);
    },

    /** Reads what a safety net can do, and refuses anything else than one. */
    read: async (net: string): Promise<NetTerms> => {
      const { limit, auction, ...signed } = netFromText(net);
      const terms = checkNet({ ...signed, ...(auction !== undefined && { auction }) });
      const { loan, owner, market, asset, units, expires } = terms;
      const amount = rescale(units, await decimalsOf(view, asset), 18, 'down');
      const stopsLiquidation = auction !== undefined;
      return { loan, owner, market, asset, amount, limit, expires, stopsLiquidation };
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
