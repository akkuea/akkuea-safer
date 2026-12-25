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
import { PriceUnavailableError } from '@akkuea/safer-core';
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
  readXoxnoAccounts,
  readXoxnoAccountsOf,
  readXoxnoBalances,
  type XoxnoReading,
} from '@akkuea/safer-xoxno';
import type { Loan, Lookup, Source } from '../shared/loans.ts';
import type { Query } from '../shared/query.ts';

export type Reader = (query: Query) => Promise<Lookup>;

/** A pool can be paused or reopened at any time, but not every few seconds. */
const POOL_LIFETIME = 5 * 60 * 1000;

/** The most accounts of one address to read, and how many of them to read together. */
const MOST_ACCOUNTS = 10;
const TOGETHER = 2;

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

  /** The loan that a protocol told us about, if there is one, with the names of what is in it. */
  const describe = async (
    base: Pick<Loan, 'id' | 'source' | 'ledger'>,
    reading: XoxnoReading,
  ): Promise<Loan[]> => {
    const { collateral, debt } = 'account' in reading ? reading.account.position : reading.holdings;
    const holdings = [...collateral, ...debt];
    if (holdings.length === 0) return [];
    const loan = { ...base, names: await namesOf(holdings.map(({ asset }) => asset)) };
    return 'account' in reading
      ? [{ ...loan, status: 'valued', ...reading.account }]
      : [{ ...loan, status: 'unpriced', asset: reading.refused.asset, holdings: reading.holdings }];
  };

  const readXoxno = async (accounts: readonly bigint[]): Promise<Loan[]> => {
    const earlier = await Promise.all(
      accounts.map((account) => readXoxnoBalances(lookUp, { controller, account })),
    );
    const { ledger, value } = await readTogether((view) =>
      readXoxnoAccounts(view, controller, accounts, earlier),
    );
    const loans = await Promise.all(
      value.map((reading, index) => {
        const account = String(accounts[index]);
        const source: Source = { protocol: 'xoxno', account };
        return describe({ id: `xoxno-${account}`, source, ledger }, reading);
      }),
    );
    return loans.flat();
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
    const id = `blend-${address}`;
    try {
      const { ledger, value } = await readTogether((view, at) =>
        readBlendState(view, at, pool, user),
      );
      return await describe({ id, source, ledger }, { account: toLendingAccount(value) });
    } catch (error) {
      if (!(error instanceof PriceUnavailableError)) throw error;
      const { ledger, value } = await readTogether((view) => readBlendHoldings(view, pool, user));
      return describe({ id, source, ledger }, { holdings: value, refused: error });
    }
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
      return { network, loans: await readXoxno([BigInt(query.account)]), leftOut: 0 };
    }
    const { address } = query;
    const found = await findLoans(address);
    const loans = await Promise.all([
      ...batches(found.accounts, TOGETHER).map(readXoxno),
      ...found.pools.map((pool) => readBlend(pool, address)),
    ]);
    return { network, loans: loans.flat(), leftOut: found.total - found.accounts.length };
  };
}

const batches = <T>(list: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, index) =>
    list.slice(index * size, (index + 1) * size),
  );
