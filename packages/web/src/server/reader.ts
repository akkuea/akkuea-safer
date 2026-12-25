import {
  poolNames,
  pools,
  readBlendBalances,
  readBlendHoldings,
  readBlendPool,
  readBlendState,
  toLendingAccount,
  type BlendPool,
} from '@akkuea/safer-blend';
import { PriceUnavailableError, type Holdings, type LendingAccount } from '@akkuea/safer-core';
import {
  anyLedger,
  readTokenNames,
  requestQueue,
  shorten,
  snapshot,
  type LedgerInfo,
  type Transport,
  type View,
} from '@akkuea/safer-soroban';
import {
  controllers,
  positionTokens,
  readXoxnoAccount,
  readXoxnoAccountsOf,
  readXoxnoHoldings,
} from '@akkuea/safer-xoxno';
import type { Loan, Lookup, Source } from '../shared/loans.ts';
import type { Query } from '../shared/query.ts';

export type Reader = (query: Query) => Promise<Lookup>;

/** A pool can be paused or reopened at any time, but not every few seconds. */
const POOL_LIFETIME = 5 * 60 * 1000;

/** The most accounts of one address to read. Each takes several requests. */
const MOST_ACCOUNTS = 10;

export interface ReaderOptions {
  /**
   * Loans to read at once, for all visitors together. Every value of a loan has to come from one
   * ledger, which lasts about five seconds. Loans that share a slow server make each other miss it,
   * and then all of them start over, so it is faster to read them one after another.
   */
  readonly atOnce?: number;
  readonly now?: () => number;
}

/**
 * Finds the loans of an address, or the one with an account number. Each loan is read at a single
 * ledger, but two loans of the same address may come from different ones.
 */
export function createReader(
  transport: Transport,
  network: 'testnet' | 'mainnet',
  { atOnce = 1, now = Date.now }: ReaderOptions = {},
): Reader {
  const controller = controllers[network];
  const lookUp = anyLedger(transport);
  const inTurn = requestQueue({ atOnce, attempts: 1 });
  const readTogether = <T>(read: (view: View, ledger: LedgerInfo) => Promise<T>) =>
    inTurn(() => snapshot(transport, read));

  const names = new Map<string, string>();
  const namesOf = async (assets: readonly string[]) => {
    const unknown = [...new Set(assets)].filter((asset) => !names.has(asset));
    for (const [asset, name] of await readTokenNames(lookUp, unknown)) names.set(asset, name);
    return Object.fromEntries(assets.map((asset) => [asset, names.get(asset) ?? shorten(asset)]));
  };

  const known = new Map<string, { pool: BlendPool; until: number }>();
  const poolAt = async (address: string): Promise<BlendPool> => {
    const cached = known.get(address);
    if (cached && cached.until > now()) return cached.pool;
    const pool = await readBlendPool(lookUp, address);
    known.set(address, { pool, until: now() + POOL_LIFETIME });
    return pool;
  };

  /** Reads a loan with its prices or, when the protocol has none, only what it holds. */
  const readLoan = async (
    base: Pick<Loan, 'id' | 'source'>,
    withPrices: (view: View, ledger: LedgerInfo) => Promise<LendingAccount>,
    withoutPrices: (view: View) => Promise<Holdings>,
  ): Promise<Loan[]> => {
    try {
      const { ledger, value } = await readTogether(withPrices);
      const { collateral, debt } = value.position;
      if (collateral.length + debt.length === 0) return [];
      const loanNames = await namesOf(value.prices.map(({ asset }) => asset));
      return [{ ...base, status: 'valued', ledger, ...value, names: loanNames }];
    } catch (error) {
      if (!(error instanceof PriceUnavailableError)) throw error;
      const { asset } = error;
      const { ledger, value: holdings } = await readTogether(withoutPrices);
      const loanNames = await namesOf(
        [...holdings.collateral, ...holdings.debt].map((holding) => holding.asset),
      );
      return [{ ...base, status: 'unpriced', ledger, asset, holdings, names: loanNames }];
    }
  };

  const readXoxno = (account: bigint): Promise<Loan[]> => {
    const id = { controller, account };
    const source: Source = { protocol: 'xoxno', account: account.toString() };
    return readLoan(
      { id: `xoxno-${account}`, source },
      (view) => readXoxnoAccount(view, id),
      (view) => readXoxnoHoldings(view, id),
    );
  };

  const readBlend = async (address: string, user: string): Promise<Loan[]> => {
    const pool = await poolAt(address);
    const source: Source = {
      protocol: 'blend',
      pool: address,
      name: poolNames[address] ?? shorten(address),
      borrowing: pool.borrowing,
      supplying: pool.supplying,
    };
    return readLoan(
      { id: `blend-${address}`, source },
      async (view, ledger) => toLendingAccount(await readBlendState(view, ledger, pool, user)),
      (view) => readBlendHoldings(view, pool, user),
    );
  };

  /** Where an address has something, which takes far fewer requests than reading it all. */
  const findLoans = async (address: string) => {
    const [accounts, used] = await Promise.all([
      readXoxnoAccountsOf(lookUp, positionTokens[network], address, MOST_ACCOUNTS),
      Promise.all(
        pools[network].map(async (pool) => {
          const { collateral, debt } = await readBlendBalances(lookUp, pool, address);
          return collateral.size + debt.size > 0 ? [pool] : [];
        }),
      ),
    ]);
    return { ...accounts, pools: used.flat() };
  };

  return async (query) => {
    if (query.kind === 'account') {
      return { network, loans: await readXoxno(BigInt(query.account)), leftOut: 0 };
    }
    const { address } = query;
    const found = await findLoans(address);
    const loans = await Promise.all([
      ...found.accounts.map(readXoxno),
      ...found.pools.map((pool) => readBlend(pool, address)),
    ]);
    return { network, loans: loans.flat(), leftOut: found.total - found.accounts.length };
  };
}
