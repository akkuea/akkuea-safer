import {
  poolNames,
  pools,
  readBlendHoldings,
  readBlendPool,
  readBlendState,
  toLendingAccount,
  type BlendPool,
} from '@akkuea/safer-blend';
import { PriceUnavailableError, type LendingAccount } from '@akkuea/safer-core';
import {
  readTokenNames,
  shorten,
  snapshot,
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

/**
 * Finds the loans of an address, or the one with an account number. Each loan is read at a single
 * ledger, but two loans of the same address may come from different ones.
 */
export function createReader(
  transport: Transport,
  network: 'testnet' | 'mainnet',
  now: () => number = Date.now,
): Reader {
  const controller = controllers[network];

  const names = new Map<string, string>();
  const namesOf = async (view: View, assets: readonly string[]) => {
    const unknown = [...new Set(assets)].filter((asset) => !names.has(asset));
    for (const [asset, name] of await readTokenNames(view, unknown)) names.set(asset, name);
    return Object.fromEntries(assets.map((asset) => [asset, names.get(asset) ?? shorten(asset)]));
  };

  const known = new Map<string, { pool: BlendPool; until: number }>();
  const poolAt = async (address: string): Promise<BlendPool> => {
    const cached = known.get(address);
    if (cached && cached.until > now()) return cached.pool;
    const { value: pool } = await snapshot(transport, (view) => readBlendPool(view, address));
    known.set(address, { pool, until: now() + POOL_LIFETIME });
    return pool;
  };

  const valued = async (view: View, account: LendingAccount) => ({
    status: 'valued' as const,
    ...account,
    names: await namesOf(
      view,
      account.prices.map(({ asset }) => asset),
    ),
  });

  const readXoxno = async (account: bigint): Promise<Loan[]> => {
    const id = { controller, account };
    const source: Source = { protocol: 'xoxno', account: account.toString() };
    const base = { id: `xoxno-${account}`, source };
    try {
      const { ledger, value } = await snapshot(transport, async (view) =>
        valued(view, await readXoxnoAccount(view, id)),
      );
      return isEmpty(value.position) ? [] : [{ ...base, ledger, ...value }];
    } catch (error) {
      if (!(error instanceof PriceUnavailableError)) throw error;
      const { ledger, value } = await snapshot(transport, (view) =>
        withoutPrices(view, error.asset, () => readXoxnoHoldings(view, id)),
      );
      return [{ ...base, ledger, ...value }];
    }
  };

  const readBlend = async (address: string, user: string): Promise<Loan[]> => {
    const pool = await poolAt(address);
    const base = {
      id: `blend-${address}`,
      source: {
        protocol: 'blend',
        pool: address,
        name: poolNames[address] ?? shorten(address),
        borrowing: pool.borrowing,
        supplying: pool.supplying,
      } satisfies Source,
    };
    try {
      const { ledger, value } = await snapshot(transport, async (view, at) =>
        valued(view, toLendingAccount(await readBlendState(view, at, pool, user))),
      );
      return isEmpty(value.position) ? [] : [{ ...base, ledger, ...value }];
    } catch (error) {
      if (!(error instanceof PriceUnavailableError)) throw error;
      const { ledger, value } = await snapshot(transport, (view) =>
        withoutPrices(view, error.asset, () => readBlendHoldings(view, pool, user)),
      );
      return [{ ...base, ledger, ...value }];
    }
  };

  const withoutPrices = async (
    view: View,
    asset: string,
    read: () => ReturnType<typeof readXoxnoHoldings>,
  ) => {
    const holdings = await read();
    const assets = [...holdings.collateral, ...holdings.debt].map((holding) => holding.asset);
    return { status: 'unpriced' as const, asset, holdings, names: await namesOf(view, assets) };
  };

  return async (query) => {
    if (query.kind === 'account') {
      return { network, loans: await readXoxno(BigInt(query.account)), leftOut: 0 };
    }
    const { address } = query;
    const readAccounts = async () => {
      const { value } = await snapshot(transport, (view) =>
        readXoxnoAccountsOf(view, positionTokens[network], address, MOST_ACCOUNTS),
      );
      const loans = await Promise.all(value.accounts.map(readXoxno));
      return { loans: loans.flat(), leftOut: value.total - value.accounts.length };
    };
    const [xoxno, ...blend] = await Promise.all([
      readAccounts(),
      ...pools[network].map((pool) => readBlend(pool, address)),
    ]);
    return { network, loans: [...xoxno.loans, ...blend.flat()], leftOut: xoxno.leftOut };
  };
}

const isEmpty = ({ collateral, debt }: LendingAccount['position']) =>
  collateral.length + debt.length === 0;
