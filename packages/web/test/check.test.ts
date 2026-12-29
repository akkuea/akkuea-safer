import { describe, expect, test } from 'bun:test';
import { encode } from '@akkuea/safer-soroban';
import { InvalidAsk } from '../src/server/asks.ts';
import { createChecker } from '../src/server/check.ts';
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
