import { expect, test } from 'bun:test';
import { createPosition, parseWad, WAD } from '@akkuea/safer-core';
import { ContractError, encode, type ContractCall, type Transport } from '@akkuea/safer-soroban';
import { readinessOf, summarize } from '../src/readiness.ts';

const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';

/** Somebody owes 100 XLM, worth a dollar each, and has this many in the wallet. `null`: cannot hold it. */
async function ready(
  balance: number | null,
  { accepts = true, owes = '100', down = '', small = '0' } = {},
) {
  const asked: string[] = [];
  const answer = (call: ContractCall) => {
    asked.push(call.method);
    if (call.method === down) throw new Error('the server is down');
    if (call.method === 'decimals') return encode.u32(7);
    if (call.method === 'balance') {
      if (balance === null) throw new ContractError(call, 1, 13, 'no trustline');
      return encode.i128(BigInt(balance) * 10n ** 7n);
    }
    if (!accepts) throw new ContractError(call, 1, 1206, 'no');
    return encode.nothing;
  };
  const transport: Transport = {
    latestLedger: () => Promise.resolve({ sequence: 1, closedAt: 1 }),
    // eslint-disable-next-line @typescript-eslint/require-await -- so that a throw rejects
    simulate: async (call) => ({ ledger: 1, value: answer(call) }),
  };
  const debt = [small, owes].map(parseWad).flatMap((amount, hub) => {
    const leg = { market: `hub${hub}:${XLM}`, asset: XLM, amount, value: amount, weighted: amount };
    return amount > 0n ? [leg] : [];
  });
  const position = createPosition({ collateral: [], debt });
  const loan = { protocol: 'xoxno', account: '7' } as const;
  return { asked, seen: await readinessOf(transport, { loan, owner: NOBODY, position }, XLM) };
}

test('repays with what the wallet can spare, and asks the contract', async () => {
  // Ten stay in the wallet, because an account cannot spend its last XLM.
  const { seen, asked } = await ready(60);
  expect(seen).toEqual({ share: WAD / 2n, worth: parseWad('50'), accepted: true });
  expect(asked).toContain('repay');
  expect((await ready(500)).seen).toMatchObject({ share: WAD, worth: parseWad('100') });
  expect((await ready(60, { accepts: false })).seen.accepted).toBe(false);
});

test('asks nothing for a wallet with nothing to repay with', async () => {
  for (const balance of [null, 0, 10]) {
    const { seen, asked } = await ready(balance);
    expect(seen).toEqual({ share: 0n, worth: 0n, accepted: null });
    expect(asked).not.toContain('repay');
  }
  expect((await ready(11, { owes: '1000' })).seen.accepted).toBeNull();
  expect((await ready(11, { owes: '0' })).asked).toEqual([]);
});

test('does not take a server that is down for an answer', async () => {
  for (const down of ['balance', 'repay']) {
    expect(await ready(60, { down }).catch(String)).toContain('is down');
  }
});

test('goes by the largest of several debts', async () => {
  const { seen } = await ready(60, { small: '25' });
  expect(seen).toEqual({ share: parseWad('0.4'), worth: parseWad('50'), accepted: true });
});

test('adds them up without saying whose they are', async () => {
  const all = await Promise.all([ready(500), ready(30), ready(12), ready(null)]);
  expect(summarize(all.map(({ seen }) => seen))).toEqual({
    some: 3,
    tenth: 2,
    whole: 1,
    accepted: 3,
    worth: parseWad('122'),
  });
});
