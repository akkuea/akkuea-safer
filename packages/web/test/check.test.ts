import { describe, expect, test } from 'bun:test';
import { ContractError, encode } from '@akkuea/safer-soroban';
import { InvalidAsk } from '../src/server/asks.ts';
import { createChecker, createRehearser } from '../src/server/check.ts';
import { agrees, type Check, type PoolAnswer } from '../src/shared/check.ts';
import { altered, NOBODY, recordedNetwork } from './network.ts';

const POOL = 'CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO';
const network = 'mainnet';
const onXoxno = { network, owner: NOBODY, loan: { protocol: 'xoxno', account: '0' } };
const onBlend = { network, owner: NOBODY, loan: { protocol: 'blend', pool: POOL } };
const checker = (transport = recordedNetwork() as Parameters<typeof altered>[0]) =>
  createChecker({ mainnet: transport, testnet: transport });

test('puts the health of XOXNO next to ours, as it was on mainnet', async () => {
  const check = await checker()(onXoxno);
  if (check.protocol !== 'xoxno') throw new Error(check.protocol);
  expect(check.safer).toBe(check.contract);
  expect(agrees(check)).toBe(true);
});

test('finds the limit of a loan on Blend, to the last unit', async () => {
  const check = await checker()(onBlend);
  expect(check).toMatchObject({ protocol: 'blend', atLimit: 'allowed', pastLimit: 'refused' });
  expect(agrees(check)).toBe(true);
});

test('has nothing to compare for a loan without debt', async () => {
  const none = altered(recordedNetwork(), 'get_account_positions', () =>
    encode.vec([encode.vec([]), encode.vec([])].map(() => encode.struct({}))),
  );
  const check = await checker(none)(onXoxno);
  expect(check.protocol).toBe('none');
  expect(agrees(check)).toBeNull();
});

test.each([
  ['a network that does not exist', { ...onXoxno, network: 'futurenet' }],
  ['somebody who does not exist', { ...onXoxno, owner: 'GABC' }],
  ['a loan of Blend without its owner', { ...onBlend, owner: null }],
  ['nothing', null],
])('refuses %s', async (_, asked) => {
  expect(await checker()(asked).catch((error: unknown) => error)).toBeInstanceOf(InvalidAsk);
});

describe('the verdict', () => {
  const blend = (atLimit: PoolAnswer, pastLimit: PoolAnswer): Check => ({
    protocol: 'blend',
    ledger: 1,
    action: 'borrow',
    asset: 'USDC',
    decimals: 7,
    limit: 1n,
    atLimit,
    pastLimit,
  });
  test.each([
    ['allowed', 'refused', true],
    ['refused', 'refused', false],
    ['allowed', 'allowed', false],
    ['unclear', 'refused', null],
  ] as const)('is honest when the pool says %s and %s', (atLimit, pastLimit, expected) => {
    expect(agrees(blend(atLimit, pastLimit))).toBe(expected);
  });
});

describe('rehearsing a payment', () => {
  const MARKET = 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75';
  /** A network whose contracts answer a payment like this. */
  const rehearser = (code: number | null | 'accepts') => {
    const reads = recordedNetwork();
    const asked: string[] = [];
    const transport: typeof reads = {
      ...reads,
      simulate: async (call) => {
        const { sequence: ledger } = await reads.latestLedger();
        if (call.method === 'decimals') return { ledger, value: encode.u32(7) };
        if (call.method === 'owner_of') return { ledger, value: encode.address(NOBODY) };
        asked.push(call.method);
        if (code === 'accepts') return { ledger, value: encode.nothing };
        throw new ContractError(call, ledger, code, 'refused');
      },
    };
    return { asked, rehearse: createRehearser({ mainnet: transport, testnet: transport }) };
  };
  const repay = { kind: 'repay', amount: 5n * 10n ** 18n };

  test('asks the contract that has the loan', async () => {
    const { asked, rehearse } = rehearser('accepts');
    const byNumber = { ...onXoxno, owner: null, ...repay, market: `hub1:${MARKET}` };
    expect((await rehearse(byNumber)).answer).toBe('accepted');
    expect((await rehearse({ ...onBlend, ...repay, kind: 'add', market: MARKET })).code).toBeNull();
    expect(asked).toEqual(['repay', 'submit']);
  });

  test('tells a short wallet from a refusal', async () => {
    const what = { ...onBlend, ...repay, market: MARKET };
    expect(await rehearser(10).rehearse(what)).toMatchObject({ answer: 'short', code: 10 });
    expect(await rehearser(1211).rehearse(what)).toMatchObject({ answer: 'refused', code: 1211 });
    expect((await rehearser(null).rehearse(what)).answer).toBe('refused');
  });

  test('refuses what is not a payment', async () => {
    const { rehearse } = rehearser('accepts');
    for (const wrong of [
      { ...onBlend, ...repay, market: 'USDC' },
      { ...onBlend, ...repay, market: MARKET, amount: 5 },
      { ...onBlend, ...repay, market: MARKET, owner: null },
    ]) {
      expect(await rehearse(wrong).catch((error: unknown) => error)).toBeInstanceOf(InvalidAsk);
    }
  });
});
