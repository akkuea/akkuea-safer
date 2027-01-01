import {
  poolNames,
  pools,
  readBlendBalances,
  readBlendHoldings,
  readBlendPool,
  readBlendRates,
  readBlendState,
  toLendingAccount,
  type BlendPool,
} from '@akkuea/safer-blend';
import {
  PriceUnavailableError,
  type LendingAccount,
  type Position,
  type Rates,
} from '@akkuea/safer-core';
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
  marketOfId,
  positionTokens,
  readLiquidationCurve,
  readSpokeOf,
  readXoxnoAccounts,
  readXoxnoAccountsOf,
  readXoxnoBalances,
  readXoxnoRates,
  vaults,
  type XoxnoReading,
} from '@akkuea/safer-xoxno';
import type { LiquidationCurve } from '@akkuea/safer-xoxno/liquidation';
import type { Loan, Lookup, Query, Source } from './loans.ts';

export type Reader = (query: Query) => Promise<Lookup>;

/** The settings of a protocol can change at any time, but not every few seconds. */
const LIFETIME = 5 * 60 * 1000;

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
  /** Milliseconds to wait for the interest rates, which nobody needs to know how a loan is. */
  readonly patience?: number;
}

/**
 * Finds the loans of an address, or the one with an account number. Each loan is read at a single
 * ledger, but two loans of the same address may come from different ones.
 */
export function createReader(
  transport: Transport,
  network: 'testnet' | 'mainnet',
  { atOnce = 1, now = Date.now, patience = 3000 }: ReaderOptions = {},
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

  /** Remembers what `read` says about each key, for a while. */
  const remember = <K, V>(read: (key: K) => Promise<V>) => {
    const known = new Map<K, { value: V; until: number }>();
    return async (key: K): Promise<V> => {
      const cached = known.get(key);
      if (cached && cached.until > now()) return cached.value;
      const value = await read(key);
      known.set(key, { value, until: now() + LIFETIME });
      return value;
    };
  };
  const poolAt = remember((address: string): Promise<BlendPool> => readBlendPool(lookUp, address));
  const curveOf = remember((spoke: number): Promise<LiquidationCurve> =>
    readLiquidationCurve(lookUp, controller, spoke),
  );

  const xoxnoRates = remember((market: string) =>
    readXoxnoRates(lookUp, vaults[network], marketOfId(market)),
  );
  const blendRates = remember(async (key: string) => {
    const [pool = '', asset = ''] = key.split(' ');
    return readBlendRates(lookUp, await poolAt(pool), asset);
  });

  /** What interest adds to a loan in a year. Without an answer, or in time, a loan is as good without it. */
  const ratesOf = async (source: Source, { collateral, debt }: Position): Promise<Rates | null> => {
    if (debt.length === 0) return null;
    const ask = async (markets: readonly string[], side: 'collateral' | 'debt') =>
      Object.fromEntries(
        await Promise.all(
          markets.map(async (market) => {
            const rates =
              source.protocol === 'xoxno'
                ? xoxnoRates(market)
                : blendRates(`${source.pool} ${market}`);
            return [market, (await rates)[side]] as const;
          }),
        ),
      );
    const names = (legs: typeof debt) => legs.map(({ market }) => market);
    return inTime(
      Promise.all([ask(names(collateral), 'collateral'), ask(names(debt), 'debt')]).then(
        ([supplied, owed]) => ({ collateral: supplied, debt: owed }),
      ),
      patience,
    );
  };

  /** The loan that a protocol told us about, if there is one, with the names of what is in it. */
  const describe = async (
    base: Pick<Loan, 'id' | 'source' | 'ledger'>,
    reading: XoxnoReading | { readonly account: LendingAccount },
    curve: LiquidationCurve | null = null,
  ): Promise<Loan[]> => {
    const { collateral, debt } = 'account' in reading ? reading.account.position : reading.holdings;
    const holdings = [...collateral, ...debt];
    if (holdings.length === 0) return [];
    const [names, rates] = await Promise.all([
      namesOf(holdings.map(({ asset }) => asset)),
      'account' in reading ? ratesOf(base.source, reading.account.position) : null,
    ]);
    const loan = { ...base, names };
    if ('refused' in reading) {
      const { refused, holdings: amounts } = reading;
      return [{ ...loan, status: 'unpriced', asset: refused.asset, holdings: amounts }];
    }
    const liquidation =
      curve && 'bonuses' in reading ? { ...curve, bonuses: reading.bonuses } : undefined;
    return [
      {
        ...loan,
        status: 'valued',
        ...reading.account,
        ...(liquidation && { liquidation }),
        ...(rates && { rates }),
      },
    ];
  };

  const readXoxno = async (accounts: readonly bigint[]): Promise<Loan[]> => {
    const [earlier, curves] = await Promise.all([
      Promise.all(accounts.map((account) => readXoxnoBalances(lookUp, { controller, account }))),
      Promise.all(
        accounts.map(async (account) => {
          const spoke = await readSpokeOf(lookUp, { controller, account });
          return spoke === null ? null : curveOf(spoke);
        }),
      ),
    ]);
    const { ledger, value } = await readTogether((view) =>
      readXoxnoAccounts(view, controller, accounts, earlier),
    );
    const loans = await Promise.all(
      value.map((reading, index) => {
        const account = String(accounts[index]);
        const source: Source = { protocol: 'xoxno', account };
        return describe({ id: `xoxno-${account}`, source, ledger }, reading, curves[index]);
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

/** What a promise answers, or `null` when it fails or takes too long. */
async function inTime<T>(answer: Promise<T>, patience: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      resolve(null);
    }, patience);
  });
  return Promise.race([answer.catch(() => null), late]).finally(() => {
    clearTimeout(timer);
  });
}

const batches = <T>(list: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, index) =>
    list.slice(index * size, (index + 1) * size),
  );
