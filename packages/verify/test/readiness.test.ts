import { expect, test } from 'bun:test';
import { createPosition, parseWad } from '@akkuea/safer-core';
import { ContractError, encode, type ContractCall, type Transport } from '@akkuea/safer-soroban';
import { helps, readinessOf, summarize } from '../src/readiness.ts';

const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const USDC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const TIN = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';

/** Somebody holds 400 XLM and owes 200 USDC and a few TIN, worth a dollar each, with this in the wallet. */
async function ready(
  wallet: Partial<Record<string, number>>,
  { refuses = '', down = '' }: { refuses?: string; down?: string } = {},
) {
  const asked: string[] = [];
  const answer = (call: ContractCall) => {
    asked.push(call.method);
    if (call.method === down) throw new Error('the server is down');
    if (call.method === refuses) throw new ContractError(call, 1, 7, 'no');
    if (call.method === 'decimals') return encode.u32(7);
    if (call.method === 'get_account_attributes') return encode.struct({ spoke_id: encode.u32(1) });
    if (call.method !== 'balance') return encode.nothing;
    const balance = wallet[call.contract];
    if (balance === undefined) throw new ContractError(call, 1, 13, 'no trustline');
    return encode.i128(BigInt(balance) * 10n ** 7n);
  };
  const transport: Transport = {
    latestLedger: () => Promise.resolve({ sequence: 1, closedAt: 1 }),
    // eslint-disable-next-line @typescript-eslint/require-await -- so that a throw rejects
    simulate: async (call) => ({ ledger: 1, value: answer(call) }),
  };
  const leg = (asset: string, dollars: string) => {
    const amount = parseWad(dollars);
    return { market: `hub1:${asset}`, asset, amount, value: amount, weighted: amount };
  };
  const position = createPosition({
    collateral: [leg(XLM, '400')],
    debt: [leg(TIN, '10'), leg(USDC, '190')],
  });
  const loan = { protocol: 'xoxno', account: '7' } as const;
  return { asked, seen: await readinessOf(transport, { loan, owner: NOBODY, position }, XLM) };
}

test('repays with what the wallet holds of the debt, and asks the contract', async () => {
  const { seen, asked } = await ready({ [USDC]: 100, [TIN]: 50 });
  // It uses the asset that does the most: 100 of 200 paid makes health twice as high.
  expect(seen).toEqual({
    repay: { lift: parseWad('1'), worth: parseWad('100'), accepted: true },
    add: null,
  });
  expect(asked).toContain('repay');
  expect(asked).not.toContain('supply');
  const refused = await ready({ [USDC]: 100 }, { refuses: 'repay' });
  expect(refused.seen.repay?.accepted).toBe(false);
});

test('adds what the wallet holds of the collateral, and leaves the last XLM there', async () => {
  const { seen } = await ready({ [XLM]: 50 });
  expect(seen).toEqual({
    repay: null,
    add: { lift: parseWad('0.1'), worth: parseWad('40'), accepted: true },
  });
  expect((await ready({ [XLM]: 10 })).seen.add).toBeNull();
});

test('does not take a server that is down for an answer', async () => {
  for (const down of ['balance', 'repay']) {
    expect(await ready({ [USDC]: 60 }, { down }).catch(String)).toContain('is down');
  }
});

test('counts what helps, without saying whose it is', async () => {
  const all = await Promise.all([
    ready({ [USDC]: 100, [XLM]: 500 }),
    ready({ [XLM]: 500 }),
    ready({ [USDC]: 5 }),
    ready({ [USDC]: 100 }, { refuses: 'repay' }),
  ]);
  expect(summarize(all.map(({ seen }) => seen))).toEqual({ repay: 1, add: 2, either: 2 });
  expect(helps({ lift: null, worth: 1n, accepted: true })).toBe(true);
});
