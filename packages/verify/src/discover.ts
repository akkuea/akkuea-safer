import {
  readBlendBalances,
  readBlendPool,
  readBlendReserve,
  toLendingAccount as valueBlend,
  type BlendPool,
  type Reserve,
} from '@akkuea/safer-blend';
import { PriceUnavailableError, WAD, type LendingAccount } from '@akkuea/safer-core';
import {
  decode,
  encode,
  requestQueue,
  snapshot,
  type RequestLimits,
  type Transport,
} from '@akkuea/safer-soroban';
import {
  marketId,
  readXoxnoBalances,
  readXoxnoMarkets,
  toLendingAccount as valueXoxno,
  type XoxnoMarket,
} from '@akkuea/safer-xoxno';
import { rpc } from '@stellar/stellar-sdk';
import type { Candidate } from './choose.ts';
import type { Target } from './targets.ts';

/** Reads in one snapshot. Few enough to finish before the next ledger, on a slow server too. */
const BATCH = 5;
/** Stop after this many account numbers in a row that hold nothing. */
const GAP = 100;
/** Look at no more than this many accounts, to be kind to a public server. */
const MOST_ACCOUNTS = 500;
const MOST_USERS = 500;
/** Seven days of ledgers. Some servers keep years, and only recent borrowers are needed. */
const RECENT_LEDGERS = 120_000;

export interface XoxnoCandidate extends Candidate {
  readonly id: bigint;
}
export interface BlendCandidate extends Candidate {
  readonly user: string;
  readonly pool: BlendPool;
}

/**
 * Finds XOXNO accounts with debt by trying account numbers from 1. Their values are rough, because
 * balances and prices come from different ledgers: good to choose from, not to compare.
 */
export async function findXoxnoAccounts(
  transport: Transport,
  controller: string,
): Promise<XoxnoCandidate[]> {
  const found = [];
  let last = 0;
  for (let first = 1; first - last <= GAP && first <= MOST_ACCOUNTS; first += BATCH) {
    const ids = Array.from({ length: BATCH }, (_, offset) => BigInt(first + offset));
    const { value } = await snapshot(transport, (view) =>
      Promise.all(
        ids.map(async (id) => ({
          id,
          balances: await readXoxnoBalances(view, { controller, account: id }),
        })),
      ),
    );
    const holding = value.filter(({ balances }) => balances.supplied.length > 0);
    last = Number(holding.at(-1)?.id ?? last);
    found.push(...holding.filter(({ balances }) => balances.borrowed.length > 0));
  }

  const keys = found.flatMap(({ balances: { supplied, borrowed } }) =>
    [...supplied, ...borrowed].map(([key]) => key),
  );
  // One at a time: pricing them all in one call takes more than the network lets a call use.
  const markets = new Map<string, XoxnoMarket>();
  for (const key of new Map(keys.map((key) => [marketId(key), key])).values()) {
    const { value } = await snapshot(transport, (view) =>
      readXoxnoMarkets(view, controller, [key]),
    );
    for (const [id, market] of value) markets.set(id, market);
  }

  const candidates: XoxnoCandidate[] = [];
  for (const { id, balances } of found) {
    const account = priced(() => valueXoxno(balances, markets));
    if (account)
      candidates.push({ id, account, group: await readGroup(transport, controller, id) });
  }
  return candidates;
}

/** The set of assets and risk settings that an XOXNO account was opened in, which it calls spoke. */
async function readGroup(transport: Transport, controller: string, id: bigint): Promise<string> {
  const { value } = await snapshot(transport, (view) =>
    view(
      { contract: controller, method: 'get_account_attributes', args: [encode.u64(id)] },
      decode.struct({ spoke_id: decode.u32 }),
    ),
  );
  return `spoke ${value.spoke_id}`;
}

/** Finds who used the network's Blend pools lately and has debt. Their values are rough too. */
export async function findBlendBorrowers(
  transport: Transport,
  rpcUrl: string,
  target: Target,
): Promise<{ candidates: BlendCandidate[]; pools: { group: string; owed: bigint }[] }> {
  const candidates: BlendCandidate[] = [];
  const owed: { group: string; owed: bigint }[] = [];
  const rewarded = await snapshot(transport, (view) =>
    view({ contract: target.backstop, method: 'reward_zone' }, decode.vec(decode.address)),
  );
  const pools = new Set([...target.pools, ...rewarded.value]);
  for (const [number, address] of [...pools].entries()) {
    const users = await recentUsers(rpcUrl, address, target.limits);
    const { value: pool } = await snapshot(transport, (view) => readBlendPool(view, address));
    const reserves = new Map<number, Reserve>();
    for (const index of pool.assets.keys()) {
      await snapshot(transport, (view, ledger) => readBlendReserve(view, ledger, pool, index)).then(
        ({ value }) => reserves.set(index, value),
        ignoreMissingPrice,
      );
    }
    const group = `pool ${number + 1}`;
    owed.push({ group, owed: await owedTo(transport, pool, reserves) });
    for (let first = 0; first < users.length; first += BATCH) {
      const batch = users.slice(first, first + BATCH);
      const { value } = await snapshot(transport, (view) =>
        Promise.all(
          batch.map(async (user) => ({
            user,
            balances: await readBlendBalances(view, address, user),
          })),
        ),
      );
      for (const { user, balances } of value) {
        if (balances.debt.size === 0 || balances.collateral.size === 0) continue;
        const used = [...balances.debt.keys(), ...balances.collateral.keys()];
        if (!used.every((index) => reserves.has(index))) continue;
        const account = valueBlend({ ...balances, reserves, priceDecimals: pool.priceDecimals });
        candidates.push({ user, pool, account, group });
      }
    }
  }
  return { candidates, pools: owed };
}

/** All that a pool is owed, in dollars, from the shares of debt that it counts. */
async function owedTo(
  transport: Transport,
  { pool, priceDecimals }: BlendPool,
  reserves: ReadonlyMap<number, Reserve>,
): Promise<bigint> {
  let all = 0n;
  for (const { asset, decimals, debtRate, price } of reserves.values()) {
    const { value } = await snapshot(transport, (view) =>
      view(
        { contract: pool, method: 'get_reserve', args: [encode.address(asset)] },
        decode.struct({ data: decode.struct({ d_supply: decode.i128 }) }),
      ),
    );
    const units = (value.data.d_supply * debtRate) / 10n ** 12n;
    all += (units * price * WAD) / 10n ** BigInt(decimals + priceDecimals);
  }
  return all;
}

/**
 * The pool events that name a user, from the most to the least likely to mean that they still owe.
 * A pool on ice takes no borrows, and an auction usually settles the whole debt.
 */
const SIGNS = [
  'borrow',
  'claim',
  'repay',
  'supply_collateral',
  'withdraw_collateral',
  'new_auction',
] as const;

/** Who used a pool lately, starting with those most likely to owe. */
async function recentUsers(rpcUrl: string, pool: string, limits: RequestLimits): Promise<string[]> {
  const server = new rpc.Server(rpcUrl);
  const send = requestQueue(limits);
  const topicOf = (name: string) => encode.symbol(name).toXdr('base64');
  const contract = { type: 'contract' as const, contractIds: [pool] };
  const filters: rpc.Api.EventFilter[] = [
    // A claim names only the user. The others name an asset or a kind of auction first.
    { ...contract, topics: [[topicOf('claim'), '*']] },
    {
      ...contract,
      topics: SIGNS.filter((name) => name !== 'claim').map((name) => [topicOf(name), '*', '*']),
    },
  ];
  const { oldestLedger, latestLedger } = await send(() => server.getHealth());
  // The oldest ledger can expire while we ask for it.
  const startLedger = Math.max(oldestLedger + 100, latestLedger - RECENT_LEDGERS);
  const best = new Map<string, number>();

  let page = await send(() => server.getEvents({ filters, startLedger, limit: 1000 }));
  for (;;) {
    for (const { topic } of page.events) {
      const [name, ...rest] = topic;
      const user = rest.at(-1);
      if (name?.type !== 'scvSymbol' || !user) continue;
      const sign = SIGNS.findIndex((known) => known === name.sym.toString());
      const address = decode.address(user);
      best.set(address, Math.min(sign, best.get(address) ?? sign));
    }
    // A cursor starts with the ledger it stopped at, in the high half of a 64-bit number.
    const reached = Number(BigInt(page.cursor.split('-')[0] ?? 0) >> 32n);
    if (reached >= latestLedger) break;
    const { cursor } = page;
    page = await send(() => server.getEvents({ filters, cursor, limit: 1000 }));
  }
  console.error(`${best.size} recent users`);
  return [...best]
    .sort(([, a], [, b]) => a - b)
    .slice(0, MOST_USERS)
    .map(([user]) => user);
}

function priced(value: () => LendingAccount): LendingAccount | null {
  try {
    return value();
  } catch (error) {
    ignoreMissingPrice(error);
    return null;
  }
}

function ignoreMissingPrice(error: unknown): void {
  if (!(error instanceof PriceUnavailableError)) throw error;
}
