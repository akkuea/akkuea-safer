import {
  checkLimit,
  readBlendPool,
  readBlendState,
  toLendingAccount,
  type Answer,
} from '@akkuea/safer-blend';
import { healthFactor } from '@akkuea/safer-core';
import {
  anyLedger,
  readTokenNames,
  shorten,
  snapshot,
  type Transport,
} from '@akkuea/safer-soroban';
import { controllers, readXoxnoAccount } from '@akkuea/safer-xoxno';
import type { Check, CheckAsk, PoolAnswer } from '../shared/check.ts';
import { invalid, isAddress, object, readLoanId } from './asks.ts';

/** Compares a loan with its contract. Throws an {@link InvalidAsk} when nobody would ask that. */
export type Checker = (asked: unknown) => Promise<Check>;

/**
 * XOXNO publishes a health factor, so we show both. Blend publishes none, so we say the most that it
 * should let this borrower take, and ask it about that and about one unit more. Those questions are
 * simulations: nothing is signed or sent.
 */
export function createChecker(transports: Record<CheckAsk['network'], Transport>): Checker {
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

const inWords = (answer: Answer): PoolAnswer =>
  answer === 'healthy' ? 'allowed' : answer === 'unhealthy' ? 'refused' : 'unclear';

function readCheckAsk(asked: unknown): CheckAsk {
  const { network, loan, owner } = object(asked);
  if (network !== 'testnet' && network !== 'mainnet') return invalid('network');
  if (owner !== null && (typeof owner !== 'string' || !isAddress(owner))) return invalid('owner');
  return { network, loan: readLoanId(loan), owner };
}
