#!/usr/bin/env bun
/**
 * Compares Safer's numbers with the contracts' own, on positions that somebody really holds.
 *
 *   bun run verify [--network testnet|mainnet] [--only xoxno|blend] [--sample <number>|all]
 *                  [--rpc <url>] [--out <directory>]
 *
 * Writes a report, and a recording of every position that differs and of the most complex one of
 * each protocol. Neither says who holds a position. Fails when a number differs, or when a protocol
 * had no position to compare.
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { checkLimit, readBlendState, toLendingAccount } from '@akkuea/safer-blend';
import { healthFactor, PriceUnavailableError } from '@akkuea/safer-core';
import {
  decode,
  recorder,
  rpcTransport,
  snapshot,
  UnstableLedgerError,
  type LedgerInfo,
  type Recording,
  type View,
} from '@akkuea/safer-soroban';
import { readXoxnoAccount } from '@akkuea/safer-xoxno';
import { anonymize } from './anonymize.ts';
import { choose } from './choose.ts';
import {
  judgeBlend,
  judgeXoxno,
  renderComparison,
  type BlendRow,
  type Row,
  type Verdict,
} from './comparison.ts';
import { findBlendBorrowers, findXoxnoAccounts } from './discover.ts';
import { targets } from './targets.ts';
import { readPriceUpdates } from './price-updates.ts';

const { values } = parseArgs({
  options: {
    network: { type: 'string', default: 'testnet' },
    only: { type: 'string' },
    // Positions to compare on each protocol.
    sample: { type: 'string', default: '20' },
    rpc: { type: 'string' },
    out: { type: 'string', default: 'verification' },
  },
});
if (values.network !== 'testnet' && values.network !== 'mainnet') {
  throw new Error(`unknown network: ${values.network}`);
}
const { only } = values;
if (only !== undefined && only !== 'xoxno' && only !== 'blend') {
  throw new Error(`unknown protocol: ${only}`);
}
const sample = values.sample === 'all' ? Infinity : Number(values.sample);
if (!(sample >= 1)) throw new Error(`not a number of positions: ${values.sample}`);
const target = targets[values.network];
const url = values.rpc ?? target.rpcUrl;
const tries: number[] = [];
let refusals = 0;
const rpc = rpcTransport({
  url,
  networkPassphrase: target.passphrase,
  limits: {
    ...target.limits,
    onTry: (took, busy) => {
      tries.push(took);
      if (busy) refusals += 1;
    },
  },
});
// Whatever happens, say how the server did. A slow one is the usual reason for a failed run.
process.on('exit', () => {
  const median = tries.toSorted((a, b) => a - b)[Math.floor(tries.length / 2)] ?? 0;
  console.error(`${tries.length} requests, ${refusals} refused, median ${Math.round(median)} ms`);
});
const skipped: string[] = [];

/** Reads one position at one ledger. `null` when it has no debt left or no usable price. */
async function record<T extends Omit<Row, 'ledger'>>(
  holder: string | bigint,
  read: (view: View, ledger: LedgerInfo) => Promise<T | null>,
): Promise<{ row: T & { ledger: LedgerInfo }; recording: Recording } | null> {
  const tape = recorder(rpc);
  try {
    const { ledger, value } = await snapshot(tape, read);
    if (value === null) return null;
    return { row: { ...value, ledger }, recording: anonymize(tape.recording(), holder) };
  } catch (error) {
    if (!(error instanceof PriceUnavailableError || error instanceof UnstableLedgerError)) {
      throw error;
    }
    skipped.push(error.message);
    return null;
  }
}

/** Keeps the recordings that are worth a second look, and drops the rest. */
async function save<T extends Row>(
  protocol: string,
  results: readonly { row: T; recording: Recording }[],
  judge: (row: T) => Verdict,
): Promise<T[]> {
  const legs = ({ account: { position } }: Row) =>
    position.collateral.length + position.debt.length;
  const [richest] = results
    .filter(({ row }) => judge(row) === 'match')
    .toSorted((a, b) => legs(b.row) - legs(a.row));
  for (const [index, result] of results.entries()) {
    if (result !== richest && judge(result.row) !== 'mismatch') continue;
    const file = join(values.out, `${protocol}-${index + 1}.json`);
    await Bun.write(file, `${JSON.stringify(result.recording, null, 2)}\n`);
  }
  return results.map(({ row }) => row);
}

async function compareXoxno(): Promise<Row[]> {
  const { controller } = target;
  const results = [];
  for (const { id, group } of choose(await findXoxnoAccounts(rpc, controller), sample)) {
    const result = await record(id, async (view) => {
      const account = await readXoxnoAccount(view, { controller, account: id });
      const health = healthFactor(account.position);
      return health === null ? null : { group, account, health };
    });
    if (result) results.push(result);
  }
  return save('xoxno', results, judgeXoxno);
}

async function compareBlend(): Promise<BlendRow[]> {
  const results = [];
  for (const { user, pool, group } of choose(await findBlendBorrowers(rpc, url, target), sample)) {
    const result = await record(user, async (view, ledger) => {
      const state = await readBlendState(view, ledger, pool, user);
      const account = toLendingAccount(state);
      const health = healthFactor(account.position);
      if (health === null) return null;
      return { group, account, health, limit: await checkLimit(view, pool.pool, user, state) };
    });
    if (result) results.push(result);
  }
  return save('blend', results, judgeBlend);
}

async function readSymbols(rows: readonly Row[]): Promise<Map<string, string>> {
  const assets = new Set(rows.flatMap(({ account }) => account.prices.map(({ asset }) => asset)));
  const symbols = new Map<string, string>();
  for (const asset of assets) {
    const { value } = await snapshot(rpc, (view) =>
      view({ contract: asset, method: 'symbol' }, decode.string),
    );
    symbols.set(asset, value === 'native' ? 'XLM' : value);
  }
  return symbols;
}

await mkdir(values.out, { recursive: true });
const updates =
  target.oracles && only !== 'blend' ? await readPriceUpdates(rpc, target.oracles) : [];
const xoxno = only === 'blend' ? null : await compareXoxno();
const blend = only === 'xoxno' ? null : await compareBlend();
const symbols = await readSymbols([...(xoxno ?? []), ...(blend ?? [])]);
const { text, passed } = renderComparison({
  network: values.network,
  xoxno,
  blend,
  skipped,
  updates,
  symbols,
});
await Bun.write(join(values.out, 'comparison.md'), text);
process.stdout.write(text);
process.exitCode = passed ? 0 : 1;
