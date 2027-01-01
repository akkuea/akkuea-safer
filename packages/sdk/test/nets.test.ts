import { afterEach, beforeEach, expect, test } from 'bun:test';
import { createTestnet, NetError } from '@akkuea/safer-actions';
import { pools } from '@akkuea/safer-blend';
import { encode, type Transport } from '@akkuea/safer-soroban';
import { fakeTestnet } from '../../actions/test/fake.ts';
import { network } from '../../actions/test/network.ts';
import {
  createNets,
  createSafer,
  parseWad,
  shareOf,
  WalletError,
  type NetLook,
  type Nets,
  type Wish,
} from '../src/index.ts';
import { createPractice, practiceWallet, type Practice } from '../src/practice.ts';

const USDC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const wallet = practiceWallet();
const spoke = encode.struct({
  liquidation_target_hf_wad: encode.i128(1_150000000000000000n),
  hf_for_max_bonus_wad: encode.i128(900000000000000000n),
  liquidation_bonus_factor_bps: encode.u32(1500),
});

let fake: ReturnType<typeof fakeTestnet>;
let progress: Parameters<typeof network>[0];
let reads: Transport;
let nets: Nets;
let practice: Practice;
let isDown = false;
beforeEach(() => {
  fake = fakeTestnet();
  progress = { owes: true, trusts: true, supplied: true, xlm: 5n * 10n ** 7n };
  reads = {
    latestLedger: () => network(progress).latestLedger(),
    simulate: async (call) => {
      if (isDown) throw new Error('down');
      const { sequence: ledger } = await network(progress).latestLedger();
      if (call.method === 'decimals') return { ledger, value: encode.u32(7) };
      if (call.method === 'get_account_attributes') {
        return { ledger, value: encode.struct({ spoke_id: encode.u32(1) }) };
      }
      if (call.method === 'get_spoke') return { ledger, value: spoke };
      if (call.method === 'symbol') return { ledger, value: encode.string('USDC') };
      return network(progress).simulate(call);
    },
  };
  const testnet = { ...createTestnet({ url: fake.url, allowHttp: true, pause: 1 }), reads };
  nets = createNets(testnet);
  practice = createPractice(testnet, { longestPause: 1 });
});
afterEach(() => fake.stop());

const wish: Wish = {
  loan: { source: { protocol: 'xoxno', account: '127' } },
  market: `hub1:${USDC}`,
  amount: parseWad('100'),
  // The health of the recorded loan is 1.1203.
  limit: parseWad('1.10'),
};

test('signs a net with any wallet, and reads back what it does', async () => {
  const net = await nets.sign(wallet, wish);
  expect(net).toStartWith('safer-net-1.');
  expect(await nets.read(net)).toMatchObject({
    loan: { protocol: 'xoxno', account: '127' },
    owner: wallet.address,
    asset: USDC,
    amount: wish.amount,
    limit: wish.limit,
    stopsLiquidation: false,
  });
});

test('waits while the loan is healthy, and repays once it is not', async () => {
  expect(await nets.look(await nets.sign(wallet, wish))).toMatchObject({
    state: 'waiting',
    over: false,
  });
  const due = await nets.sign(wallet, { ...wish, limit: parseWad('1.25') });
  const seen: NetLook[] = [];
  for await (const look of nets.watch(due, { every: 1 })) seen.push(look);
  expect(seen).toMatchObject([
    { state: 'sent', over: true, amount: wish.amount, calledOff: false },
  ]);
  expect(await nets.look(due)).toMatchObject({ state: 'used', over: true });
});

test('goes on watching after a look that failed', async () => {
  const net = await nets.sign(wallet, wish);
  const stop = new AbortController();
  const states: string[] = [];
  isDown = true;
  for await (const { state } of nets.watch(net, { every: 1, signal: stop.signal })) {
    states.push(state);
    isDown = false;
    if (states.length === 2) stop.abort();
  }
  expect(states).toEqual(['unreachable', 'waiting']);
});

test('cancels a net for everybody who has it', async () => {
  const net = await nets.sign(wallet, wish);
  expect(await nets.cancel(wallet, net)).toMatch(/^[0-9a-f]{64}$/);
  expect(await nets.look(net)).toMatchObject({ state: 'used', over: true });
});

test('a loan pays by itself once it holds some of what it owes', async () => {
  const fromLoan: Wish = { ...wish, from: 'loan' };
  const early = await nets.sign(wallet, fromLoan).catch(String);
  expect(early).toContain('does not hold that much of what it owes');

  await testnetKnows();
  expect(await nets.reserve(wallet, wish)).toMatch(/^[0-9a-f]{64}$/);
  expect(fake.sent.at(-1)?.method).toBe('supply');
  progress = { ...progress, reserve: 300n };
  const net = await nets.sign(wallet, fromLoan);
  expect(await nets.read(net)).toMatchObject({ from: 'loan', amount: wish.amount, asset: USDC });
  expect(await nets.look(net)).toMatchObject({ state: 'waiting' });
  // XOXNO would refuse it by then, so nobody signs it and trusts it.
  const late = await nets.sign(wallet, { ...fromLoan, limit: parseWad('1.01') }).catch(String);
  expect(late).toContain('choose a higher limit');
});

test('asks twice on Blend, for one repayment that also stops a liquidation', async () => {
  const [pool] = pools.testnet;
  let asked = 0;
  const counting = {
    address: wallet.address,
    signAuthEntry: (...what: Parameters<typeof wallet.signAuthEntry>) => {
      asked++;
      return wallet.signAuthEntry(...what);
    },
  };
  const source = { protocol: 'blend', pool, name: '', borrowing: true, supplying: true } as const;
  const market = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
  const net = await nets.sign(counting, { ...wish, loan: { source }, market });
  expect(asked).toBe(2);
  expect((await nets.read(net)).stopsLiquidation).toBe(true);

  const orElse = [parseWad('50'), parseWad('25')];
  const both = await nets.sign(counting, { ...wish, loan: { source }, market, orElse });
  expect(asked).toBe(8);
  expect(await nets.read(both)).toMatchObject({ amount: wish.amount, orElse });
});

test('refuses what is no safety net, no signature and no number of days', async () => {
  expect(
    await nets
      .watch('hello')
      .next()
      .catch((error: unknown) => error),
  ).toBeInstanceOf(NetError);
  expect(await nets.sign(wallet, { ...wish, days: 29 }).catch(String)).toContain(
    'from 1 to 28 days',
  );
  for (const signedAuthEntry of ['AAAA', '<no>']) {
    const broken = { ...wallet, signAuthEntry: () => Promise.resolve({ signedAuthEntry }) };
    const refused = await nets.sign(broken, wish).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(WalletError);
  }
  const stranger = { ...practiceWallet(), address: wallet.address };
  expect(await nets.sign(stranger, wish).catch(() => 'refused')).toBe('refused');
});

test('opens a practice loan, makes it fall and gives the money back', async () => {
  progress = { xlm: 1n };
  const opening = practice.open(wallet, 'xoxno');
  // The recording has a loan from the start of the next step.
  progress = { owes: true, trusts: true, supplied: true, xlm: 5n * 10n ** 7n };
  expect(await opening).toEqual({ protocol: 'xoxno', account: '127' });
  const loan = { protocol: 'xoxno', account: '127' } as const;
  await testnetKnows();
  // Somebody else moved the same market at that moment, so it goes again.
  fake.fails = 'the first time';
  expect(await practice.fall(wallet, loan)).toMatch(/^[0-9a-f]{64}$/);
  expect(await practice.giveBack(wallet, loan)).toMatch(/^[0-9a-f]{64}$/);
  expect(fake.sent.map(({ method }) => method).slice(-2)).toEqual(['withdraw', 'repay']);
  progress = { ...progress, owes: false };
  expect(await practice.giveBack(wallet, loan)).toBeNull();
  expect(await practice.fall(wallet, loan).catch(String)).toContain('no more room');
});

const testnetKnows = () =>
  createTestnet({ url: fake.url, allowHttp: true, pause: 1 }).fund(wallet.address);

test('walks to a practice loan, and tries again when the network refuses a step', async () => {
  progress = {};
  const { fund } = createTestnet({ url: fake.url, allowHttp: true, pause: 1 });
  const base = { ...createTestnet({ url: fake.url, allowHttp: true, pause: 1 }), reads };
  const walking = createPractice(
    {
      ...base,
      fund: async (address) => {
        await fund(address);
        progress = { xlm: 1n };
        fake.fails = 'the first time';
      },
      submit: async (signed) => {
        const receipt = await base.submit(signed);
        progress = { owes: true, trusts: true, supplied: true, xlm: 1n };
        return receipt;
      },
    },
    { longestPause: 1 },
  );
  expect(await walking.open(wallet, 'xoxno')).toEqual({ protocol: 'xoxno', account: '127' });
  expect(fake.sent.length).toBeGreaterThan(1);
});

test('takes a share of a debt', () => {
  expect(shareOf(parseWad('200'), 25)).toBe(parseWad('50'));
});

test('a loan that was read on testnet is what a wish needs', async () => {
  const safer = createSafer({ network: 'testnet', transport: reads });
  const loan = await safer.xoxnoLoan(127n);
  if (loan?.status !== 'valued') throw new Error('there is a loan');
  const [debt] = loan.position.debt;
  if (!debt) throw new Error('something is owed');
  const net = await nets.sign(wallet, {
    ...wish,
    loan,
    market: debt.market,
    amount: shareOf(debt.amount, 25),
  });
  expect((await nets.read(net)).loan).toEqual({ protocol: 'xoxno', account: '127' });
});
