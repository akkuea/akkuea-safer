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
import { pools, readBlendPool, readBlendState, toLendingAccount } from '@akkuea/safer-blend';
import { healthFactor, PriceUnavailableError } from '@akkuea/safer-core';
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

/**
 * Reads one position at one ledger and saves what the network answered. `null` when there is
 * nothing to compare: no debt, or a price that the protocol would refuse.
 */
async function record<T>(
  name: string,
  read: (view: View, ledger: LedgerInfo) => Promise<T | null>,
): Promise<(T & { ledger: LedgerInfo }) | null> {
  const tape = recorder(rpc);
  try {
    const { ledger, value } = await snapshot(tape, read);
    if (value === null) return null;
    await Bun.write(
      join(values.out, `${name}.json`),
      `${JSON.stringify(tape.recording(), null, 2)}\n`,
    );
    return { ...value, ledger };
  } catch (error) {
    if (!(error instanceof PriceUnavailableError)) throw error;
    skipped.push({ name, reason: error.message });
    return null;
  }
}

async function compareXoxno(): Promise<XoxnoRow[]> {
  const rows: XoxnoRow[] = [];
  for (const id of await findXoxnoAccounts(rpc, controllers.testnet)) {
    if (rows.length === SAMPLE) break;
    const row = await record(`xoxno-${id}`, async (view) => {
      const account = await readXoxnoAccount(view, {
        controller: controllers.testnet,
        account: id,
      });
      const health = healthFactor(account.position);
      return health === null ? null : { id: String(id), account, health };
    });
    if (row) rows.push(row);
  }
  return rows;
}

async function compareBlend(): Promise<BlendRow[]> {
  const rows: BlendRow[] = [];
  const [address] = pools.testnet;
  const { value: pool } = await snapshot(rpc, (view) => readBlendPool(view, address));
  for (const user of await findBlendBorrowers(RPC_URL, address)) {
    if (rows.length === SAMPLE) break;
    const row = await record(`blend-${user}`, async (view, ledger) => {
      const state = await readBlendState(view, ledger, pool, user);
      const account = toLendingAccount(state);
      const health = healthFactor(account.position);
      if (health === null) return null;
      return {
        id: user,
        account,
        health,
        limit: await checkLimit(view, { pool: address, user }, state),
      };
    });
    if (row) rows.push(row);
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
