import {
  checkLimit,
  readBlendPool,
  readBlendState,
  toLendingAccount,
  type Answer,
} from '@akkuea/safer-blend';
import { callFor, type Payment } from '@akkuea/safer-actions';
import { healthFactor, rescale } from '@akkuea/safer-core';
import {
  anyLedger,
  ContractError,
  decode,
  encode,
  readTokenNames,
  shorten,
  snapshot,
  type Transport,
} from '@akkuea/safer-soroban';
import { controllers, positionTokens, readXoxnoAccount } from '@akkuea/safer-xoxno';
import type { Check, CheckAsk, PoolAnswer, Rehearsed } from '../shared/check.ts';
import { assetOf, invalid, isAddress, object, readAmount, readLoanId, readMarket } from './asks.ts';

type Transports = Readonly<Record<CheckAsk['network'], Transport>>;

/** Compares a loan with its contract. Throws an `InvalidAsk` when nobody would ask that. */
export type Checker = (asked: unknown) => Promise<Check>;

/** Asks a contract what it would say to a payment. Throws an `InvalidAsk` too. */
export type Rehearser = (asked: unknown) => Promise<Rehearsed>;

/**
 * XOXNO publishes a health factor, so we show both. Blend publishes none, so we say the most that it
 * should let this borrower take, and ask it about that and about one unit more. Those questions are
 * simulations: nothing is signed or sent.
 */
export function createChecker(transports: Transports): Checker {
  return async (asked) => {
    const { network, loan, owner } = readCheckAsk(asked);
    const transport = transports[network];
    if (loan.protocol === 'xoxno') {
      const { ledger, value } = await snapshot(transport, (view) =>
        readXoxnoAccount(view, { controller: controllers[network], account: BigInt(loan.account) }),
      );
      const safer = healthFactor(value.position);
      const contract = value.reportedHealth;
      return safer === null || contract === null || contract === undefined
        ? { protocol: 'none', ledger: ledger.sequence }
        : { protocol: 'xoxno', ledger: ledger.sequence, safer, contract };
    }

    const user = owner ?? invalid('owner');
    const lookUp = anyLedger(transport);
    const pool = await readBlendPool(lookUp, loan.pool);
    const { ledger, value } = await snapshot(transport, async (view, at) => {
      const state = await readBlendState(view, at, pool, user);
      const hasDebt = healthFactor(toLendingAccount(state).position) !== null;
      const limit = hasDebt ? await checkLimit(view, loan.pool, user, state) : null;
      return limit && { ...limit, decimals: state.reserves.get(limit.index)?.decimals ?? 7 };
    });
    if (!value) return { protocol: 'none', ledger: ledger.sequence };
    const { action, asset, limit, decimals, atLimit, pastLimit } = value;
    const names = await readTokenNames(lookUp, [asset]);
    return {
      protocol: 'blend',
      ledger: ledger.sequence,
      action,
      asset: names.get(asset) ?? shorten(asset),
      decimals,
      limit,
      atLimit: inWords(atLimit),
      pastLimit: inWords(pastLimit),
    };
  };
}

/**
 * Simulates a payment of the owner of a loan, on the contract that has the loan. The network runs it as if
 * the owner had signed, and throws the result away. So it works on mainnet, where Safer signs nothing.
 */
export function createRehearser(transports: Transports): Rehearser {
  return async (asked) => {
    const { network, loan, owner: named } = readCheckAsk(asked);
    const { kind, market, amount } = object(asked);
    const transport = transports[network];
    const view = anyLedger(transport);
    const asset = readMarket(market);
    const [decimals, owner] = await Promise.all([
      view({ contract: assetOf(asset), method: 'decimals' }, decode.u32),
      // Whoever looked up an account of XOXNO by its number did not say whose it is.
      loan.protocol === 'xoxno'
        ? view(
            {
              contract: positionTokens[network],
              method: 'owner_of',
              args: [encode.u32(Number(loan.account))],
            },
            decode.address,
          )
        : (named ?? invalid('owner')),
    ]);
    const payment: Payment = {
      kind: kind === 'add' ? 'add' : 'repay',
      loan,
      owner,
      market: asset,
      units: rescale(readAmount(amount), 18, decimals, 'up'),
    };
    const call = await callFor(view, payment, network);
    try {
      const { ledger } = await transport.simulate(call);
      return { answer: 'accepted', ledger, code: null };
    } catch (error) {
      if (!(error instanceof ContractError)) throw error;
      const { code, ledger } = error;
      return { answer: SHORT.includes(code ?? 0) ? 'short' : 'refused', ledger, code };
    }
  };
}

/** What the token of a Stellar asset says when a balance is too small, and when there is none. */
const SHORT = [10, 13];

const inWords = (answer: Answer): PoolAnswer =>
  answer === 'healthy' ? 'allowed' : answer === 'unhealthy' ? 'refused' : 'unclear';

function readCheckAsk(asked: unknown): CheckAsk {
  const { network, loan, owner } = object(asked);
  if (network !== 'testnet' && network !== 'mainnet') return invalid('network');
  if (owner !== null && (typeof owner !== 'string' || !isAddress(owner))) return invalid('owner');
  return { network, loan: readLoanId(loan), owner };
}
