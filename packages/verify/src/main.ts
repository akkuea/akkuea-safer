#!/usr/bin/env bun
/**
 * Compares Safer's numbers with the contracts' own on testnet, and records every position it read.
 *
 *   bun run verify [--out <directory>]
 *
 * Fails when a number differs, or when a protocol had no position to compare.
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pools, readBlendAccount, readBlendState } from '@akkuea/safer-blend';
import { healthFactor, PriceUnavailableError, type LendingAccount } from '@akkuea/safer-core';
import {
  recorder,
  rpcTransport,
  snapshot,
  type LedgerInfo,
  type View,
} from '@akkuea/safer-soroban';
import { controllers, readXoxnoAccount } from '@akkuea/safer-xoxno';
import { Networks } from '@stellar/stellar-sdk';
import { checkLimit } from './blend-limit.ts';
import { findBlendBorrowers, findXoxnoAccounts } from './discover.ts';
import { renderComparison, type BlendRow, type Skipped, type XoxnoRow } from './comparison.ts';

const RPC_URL = 'https://soroban-testnet.stellar.org';
/** Positions to compare on each protocol. Enough to see odd ones, and kind to a public server. */
const SAMPLE = 20;

const { values } = parseArgs({ options: { out: { type: 'string', default: 'verification' } } });
const rpc = rpcTransport({ url: RPC_URL, networkPassphrase: Networks.TESTNET });
const skipped: Skipped[] = [];

/** Reads one account and saves what the network answered. `null` when it has no debt or no price. */
async function readAndRecord(
  name: string,
  read: (view: View, ledger: LedgerInfo) => Promise<LendingAccount>,
): Promise<{ ledger: LedgerInfo; account: LendingAccount; health: bigint } | null> {
  const tape = recorder(rpc);
  try {
    const { ledger, value: account } = await snapshot(tape, read);
    const health = healthFactor(account.position);
    if (health === null) return null;
    const file = join(values.out, `${name}.json`);
    await Bun.write(file, `${JSON.stringify(tape.recording(), null, 2)}\n`);
    return { ledger, account, health };
  } catch (error) {
    if (!(error instanceof PriceUnavailableError)) throw error;
    skipped.push({ name, reason: error.message });
    return null;
  }
}

async function compareXoxno(): Promise<XoxnoRow[]> {
  const rows: XoxnoRow[] = [];
  for (const account of await findXoxnoAccounts(rpc, controllers.testnet)) {
    if (rows.length === SAMPLE) break;
    const id = { controller: controllers.testnet, account };
    const result = await readAndRecord(`xoxno-${account}`, (view) => readXoxnoAccount(view, id));
    if (result) rows.push({ id: String(account), ...result });
  }
  return rows;
}

async function compareBlend(): Promise<BlendRow[]> {
  const rows: BlendRow[] = [];
  for (const user of await findBlendBorrowers(RPC_URL, pools.testnet)) {
    if (rows.length === SAMPLE) break;
    const id = { pool: pools.testnet, user };
    const result = await readAndRecord(`blend-${user}`, (view, ledger) =>
      readBlendAccount(view, ledger, id),
    );
    if (!result) continue;
    const { value: limit } = await snapshot(rpc, async (view, ledger) => {
      const state = await readBlendState(view, ledger, id);
      const [owed] = state.debt.keys();
      return owed === undefined ? null : checkLimit(view, id, state, owed);
    });
    rows.push({ id: user, ...result, limit });
  }
  return rows;
}

await mkdir(values.out, { recursive: true });
const xoxno = await compareXoxno();
const blend = await compareBlend();
const { text, passed } = renderComparison({ xoxno, blend, skipped });
await Bun.write(join(values.out, 'comparison.md'), text);
process.stdout.write(text);
process.exitCode = passed ? 0 : 1;
