#!/usr/bin/env bun
/**
 * Writes what XLM was worth in USDC over the last year, every 15 minutes, as people traded it on Stellar
 * itself. It asks a public Horizon server, which keeps about a year.
 *
 *   bun packages/verify/src/prices.ts > packages/verify/data/xlm.json
 */
import { setTimeout as sleep } from 'node:timers/promises';

export interface Prices {
  /** When the first one begins, in Unix seconds. */
  readonly from: number;
  /** Seconds between one and the next. */
  readonly step: number;
  /** Average prices, weighted by amount, in millionths of a dollar. */
  readonly prices: readonly number[];
}

interface Trades {
  readonly _embedded: { readonly records: readonly { timestamp: string; avg: string }[] };
}

const STEP = 900;
const DAYS = 360;
const PAGE = 200;

async function ask(from: number): Promise<Trades> {
  const query = new URLSearchParams({
    base_asset_type: 'native',
    counter_asset_type: 'credit_alphanum4',
    counter_asset_code: 'USDC',
    counter_asset_issuer: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
    resolution: String(STEP * 1000),
    start_time: String(from * 1000),
    end_time: String((from + PAGE * STEP) * 1000),
    order: 'asc',
    limit: String(PAGE),
  });
  for (let attempt = 1; ; attempt++) {
    const answer = await fetch(`https://horizon.stellar.org/trade_aggregations?${String(query)}`);
    if (answer.ok) return (await answer.json()) as Trades;
    if (attempt === 30) throw new Error(`Horizon answers ${answer.status}`);
    // It says in how many seconds it takes questions again.
    const wait = Number(answer.headers.get('x-ratelimit-reset') ?? 5);
    await sleep(Math.min(60, Math.max(5, wait)) * 1_000);
  }
}

if (import.meta.main) {
  const day = 86_400;
  const until = Math.floor(Date.now() / 1000 / day) * day;
  const from = until - DAYS * day;
  const prices: number[] = [];
  let last = 0;
  for (let at = from; at < until; at += PAGE * STEP) {
    const { _embedded } = await ask(at);
    const seen = new Map(_embedded.records.map((one) => [Number(one.timestamp) / 1000, one.avg]));
    for (let slot = at; slot < Math.min(until, at + PAGE * STEP); slot += STEP) {
      const avg = seen.get(slot);
      // Without a trade in 15 minutes, the price is still the last one.
      last = avg === undefined ? last : Math.round(Number(avg) * 1e6);
      prices.push(last);
    }
  }
  if (prices.includes(0)) throw new Error('there was no trade at the beginning');
  console.log(JSON.stringify({ from, step: STEP, prices } satisfies Prices));
}
