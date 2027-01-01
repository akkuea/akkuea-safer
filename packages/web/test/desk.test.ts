import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { COPIES, createTestnet, netFromText, termsOf } from '@akkuea/safer-actions';
import { pools } from '@akkuea/safer-blend';
import { parseWad } from '@akkuea/safer-core';
import { ContractError, encode, type Transport } from '@akkuea/safer-soroban';
import { Keypair } from '@stellar/stellar-sdk';
import { fakeTestnet } from '../../actions/test/fake.ts';
import { network } from '../../actions/test/network.ts';
import type { Reader } from '@akkuea/safer';
import { InvalidAsk } from '../src/server/asks.ts';
import { createDesk, RefusedAsk, type Desk } from '../src/server/desk.ts';
import { createApp, LONGEST_BODY } from '../src/server/app.ts';
import { stringify } from '../src/shared/json.ts';
import { COPIES as SHOWN, type Answers, type Ask } from '../src/shared/testnet.ts';

const USDC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const borrower = Keypair.random();
const owner = borrower.publicKey();
const sign = (payload: string) =>
  Buffer.from(borrower.sign(Buffer.from(payload, 'base64'))).toString('base64');

/** Reads a recorded loan, and sends to a server that stands in for testnet. */
let fake: ReturnType<typeof fakeTestnet>;
let progress: Parameters<typeof network>[0] = { owes: true };
let desk: Desk;
beforeAll(() => {
  fake = fakeTestnet();
  const reads: Transport = {
    latestLedger: () => network(progress).latestLedger(),
    simulate: async (call) => {
      const at = network(progress);
      const { sequence: ledger } = await at.latestLedger();
      if (call.method === 'decimals') return { ledger, value: encode.u32(7) };
      if (call.method === 'symbol') return { ledger, value: encode.string('USDC') };
      return at.simulate(call);
    },
  };
  desk = createDesk({ ...createTestnet({ url: fake.url, allowHttp: true, pause: 1 }), reads });
});
afterAll(() => fake.stop());

const ask = async <K extends Ask['do']>(what: Extract<Ask, { do: K }>) =>
  (await desk(what)) as Answers[K];
const amount = {
  loan: { protocol: 'xoxno', account: '127' },
  owner,
  market: `hub1:${USDC}`,
  amount: parseWad('100'),
} as const;

const signedNet = async (limit: string, half = false) => {
  const unsigned = await ask({ do: 'net', days: 7, half, ...amount });
  const signatures = unsigned.map(({ payload }) => sign(payload));
  return (await ask({ do: 'seal', unsigned, signatures, limit: parseWad(limit) })).net;
};

test('walks somebody to a practice loan', async () => {
  const practice = { do: 'practice', protocol: 'xoxno', owner } as const;
  progress = {};
  expect(await ask(practice)).toEqual({ step: 'fund' });
  expect(fake.accounts.has(owner)).toBe(true);
  progress = { xlm: 1n };
  const next = await ask(practice);
  if (next.step !== 'trust') throw new Error(next.step);
  const { xdr, payload } = next.toSign;
  const { hash } = await ask({ do: 'send', xdr, owner, signature: sign(payload) });
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  progress = { xlm: 1n, trusts: true, supplied: true, owes: true };
  expect(await ask(practice)).toEqual({ step: 'done', loan: 'xoxno-127' });
  // The same loan is not a copy yet of one with another health.
  expect((await ask({ ...practice, like: parseWad('1.5') })).step).toBe('borrow');
  expect(COPIES).toEqual(SHOWN);
});

test('prepares a payment to sign now', async () => {
  const { xdr, payload } = await ask({ do: 'pay', kind: 'repay', ...amount });
  await ask({ do: 'send', xdr, owner, signature: sign(payload) });
  expect(fake.sent.at(-1)).toEqual({ source: owner, method: 'repay' });
});

test('leaves a net waiting, and sends it once health is below its limit', async () => {
  const waiting = await signedNet('1.10');
  expect(termsOf(netFromText(waiting).entry).units).toBe(100_0000000n);
  // Its health was 1.1203.
  expect(await ask({ do: 'look', net: waiting })).toMatchObject({
    state: 'waiting',
    owner,
    protocol: 'xoxno',
    loan: 'xoxno-127',
    asset: 'USDC',
    amount: parseWad('100'),
  });
  const tries = await ask({ do: 'misuse', net: waiting });
  expect(tries.map(({ said }) => said === null)).toEqual([true, false, false, false]);
  const due = await signedNet('1.25');
  const sent = await ask({ do: 'look', net: due });
  expect(sent.state).toBe('sent');
  expect(sent.hash).toMatch(/^[0-9a-f]{64}$/);
  expect((await ask({ do: 'look', net: due })).state).toBe('used');
});

test('takes both signatures of a net on Blend, for the same repayment', async () => {
  const [pool] = pools.testnet;
  const market = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
  const loan = { protocol: 'blend', pool } as const;
  const unsigned = await ask({ do: 'net', days: 7, half: true, ...amount, loan, market });
  expect(unsigned).toHaveLength(4);
  const signatures = unsigned.map(({ payload }) => sign(payload));
  const seal = { do: 'seal', unsigned, signatures, limit: parseWad('1.2') } as const;
  // Nothing that the page asks for is longer than this.
  expect(stringify(seal).length).toBeLessThan(LONGEST_BODY / 2);
  const { net } = await ask(seal);
  const { auction = '', smaller = [] } = netFromText(net);
  expect(termsOf(auction).stopsAuction).toBe(true);
  expect(termsOf(smaller[0]?.auction ?? '')).toMatchObject({
    stopsAuction: true,
    units: 50_0000000n,
  });
});

test('signs for a loan that pays by itself, and says how low health can go', async () => {
  const fromLoan = { limit: parseWad('1.10') };
  const wanted = { do: 'net', days: 7, half: false, fromLoan, ...amount } as const;
  await expect(ask(wanted)).rejects.toThrow('does not hold that much');
  const before = progress;
  progress = { ...progress, reserve: 300n };
  const unsigned = await ask(wanted);
  const signatures = unsigned.map(({ payload }) => sign(payload));
  const { net } = await ask({ do: 'seal', unsigned, signatures, limit: fromLoan.limit });
  const look = await ask({ do: 'look', net });
  expect(look).toMatchObject({ state: 'waiting', from: 'loan', amount: amount.amount });
  expect(look.lowest).toBeLessThan(fromLoan.limit);
  // Its owner took the reserve out.
  progress = before;
  expect((await ask({ do: 'look', net })).lowest).toBeNull();
});

test('says that it can pay half, when half was signed too', async () => {
  const look = await ask({ do: 'look', net: await signedNet('1.10', true) });
  expect(look).toMatchObject({
    amount: parseWad('100'),
    orElse: [parseWad('50')],
    holdsLess: false,
  });
});

test('makes the health of a practice loan fall, and says when there is no more room', async () => {
  const { loan } = amount;
  const { xdr, payload } = await ask({ do: 'fall', loan, owner });
  await ask({ do: 'send', xdr, owner, signature: sign(payload) });
  expect(fake.sent.at(-1)).toEqual({ source: owner, method: 'withdraw' });
  const back = await ask({ do: 'settle', loan, owner });
  await ask({ do: 'send', xdr: back.xdr, owner, signature: sign(back.payload) });
  expect(fake.sent.at(-1)).toEqual({ source: owner, method: 'repay' });
  progress = {};
  const nothing = await desk({ do: 'settle', loan, owner }).catch((error: unknown) => error);
  expect(nothing).toBeInstanceOf(RefusedAsk);
  const none = await desk({ do: 'fall', loan, owner }).catch((error: unknown) => error);
  expect(none).toBeInstanceOf(RefusedAsk);
  progress = { xlm: 1n, trusts: true, supplied: true, owes: true };
});

test('makes a net worthless when its owner asks', async () => {
  const net = await signedNet('1.10');
  const unsigned = await ask({ do: 'cancel', net });
  const { hash } = await ask({ do: 'drop', unsigned, signature: sign(unsigned.payload) });
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  expect((await ask({ do: 'look', net })).state).toBe('used');
  const [other] = await ask({ do: 'net', days: 7, half: false, ...amount });
  if (!other) throw new Error('there is nothing to sign');
  const wrong = desk({ do: 'drop', unsigned: other, signature: sign(other.payload) });
  expect(await wrong.catch((error: unknown) => error)).toBeInstanceOf(RefusedAsk);
});

test('passes on what the network said when it refuses', async () => {
  fake.fails = 'at once';
  const { xdr, payload } = await ask({ do: 'pay', kind: 'repay', ...amount });
  const refused = desk({ do: 'send', xdr, owner, signature: sign(payload) });
  expect(await refused.catch((error: unknown) => error)).toBeInstanceOf(RefusedAsk);
  fake.fails = null;
});

describe('does only what the pages ask for', () => {
  const unsigned = { entry: 'AAAA', expires: 1, xdr: 'AAAA', payload: 'AAAA' };
  test.each([
    ['nothing', null],
    ['something else', { do: 'withdraw' }],
    [
      'a wrong owner',
      {
        do: 'practice',
        protocol: 'xoxno',
        owner: owner.replace(/.$/, (last) => (last === '7' ? '6' : '7')),
      },
    ],
    ['no amount', { do: 'pay', kind: 'repay', ...amount, amount: 0n }],
    ['an amount that is not exact', { do: 'pay', kind: 'repay', ...amount, amount: 1.5 }],
    [
      'a pool that is not a contract',
      { ...amount, do: 'pay', loan: { protocol: 'blend', pool: 'C' } },
    ],
    ['a net for years', { do: 'net', days: 1000, ...amount }],
    [
      'a net without its terms',
      {
        do: 'seal',
        signatures: ['AAAA'],
        limit: 1n,
        unsigned: [{ ...unsigned, xdr: 7 }],
      },
    ],
    [
      'a signature that is not one',
      { do: 'seal', signatures: ['<'], limit: 1n, unsigned: [unsigned] },
    ],
    ['fewer signatures', { do: 'seal', signatures: [], limit: 1n, unsigned: [unsigned] }],
    ['no list to sign', { do: 'seal', signatures: [], limit: 1n, unsigned }],
    ['a copy too near', { do: 'practice', owner, like: 1_100000000000000000n }],
    ['a copy too far', { do: 'practice', owner, like: 11_000000000000000000n }],
    ['a net that is not text', { do: 'look', net: 7 }],
  ])('%s', async (_, asked) => {
    expect(await desk(asked).catch((error: unknown) => error)).toBeInstanceOf(InvalidAsk);
  });
});

describe('over the network', () => {
  const read: Reader = () => Promise.resolve({ network: 'testnet', loans: [], leftOut: 0 });
  const app = (act: Desk) => createApp({ read, testnet: { read, act }, assets: new Map() });
  const post = (act: Desk, body: string, path = '/api/act') =>
    app(act)(new Request(`http://safer.test${path}`, { method: 'POST', body }));

  test('answers, and says why when it does not', async () => {
    const look = stringify({ do: 'practice', protocol: 'xoxno', owner });
    expect((await post(desk, look)).status).toBe(200);
    const refuse: Desk = () => Promise.reject(new RefusedAsk('Error(Contract, #10)'));
    const refused = await post(refuse, look);
    expect([refused.status, await refused.text()]).toEqual([
      422,
      '{"error":"refused","reason":"Error(Contract, #10)"}',
    ]);
    const broken: Desk = () =>
      Promise.reject(new ContractError({ contract: 'C', method: 'm' }, 1, 1, ''));
    expect((await post(broken, look)).status).toBe(502);
    expect((await post(desk, '{"do":')).status).toBe(400);
    expect((await post(desk, 'x'.repeat(40_000))).status).toBe(400);
    expect((await post(desk, '7', '/api/testnet/loans')).status).toBe(200);
  });

  test('turns people away when too many wait', async () => {
    const never: Desk = () => new Promise(() => undefined);
    const busy = createApp({
      read,
      testnet: { read, act: never },
      assets: new Map(),
      most: 1,
    });
    const request = () => new Request('http://safer.test/api/act', { method: 'POST', body: '{}' });
    void busy(request());
    await Bun.sleep(1);
    expect((await busy(request())).status).toBe(503);
  });
});
