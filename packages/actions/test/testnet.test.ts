import { afterEach, beforeEach, expect, test } from 'bun:test';
import { pools } from '@akkuea/safer-blend';
import { parseWad } from '@akkuea/safer-core';
import { Keypair, xdr } from '@stellar/stellar-sdk';
import {
  callFor,
  checkNet,
  createTestnet,
  DAY,
  LONGEST,
  makeNet,
  netFromText,
  netToText,
  paymentsOf,
  signNet,
  signTransaction,
  termsOf,
  type Payment,
  type Testnet,
} from '../src/index.ts';
import { fakeTestnet } from './fake.ts';

const USDC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const borrower = Keypair.random();
const owner = borrower.publicKey();
const repay: Payment = {
  kind: 'repay',
  loan: { protocol: 'xoxno', account: '127' },
  owner,
  market: `hub1:${USDC}`,
  units: 1_000_0000000n,
};
/** Repaying asks the network for nothing. */
const noView = () => Promise.reject(new Error('nothing to read'));
const sign = (payload: string, key = borrower) =>
  Buffer.from(key.sign(Buffer.from(payload, 'base64'))).toString('base64');

let fake: ReturnType<typeof fakeTestnet>;
let testnet: Testnet;
beforeEach(() => {
  fake = fakeTestnet();
  testnet = createTestnet({ url: fake.url, allowHttp: true, pause: 1 });
});
afterEach(() => fake.stop());

const signedNet = async () => {
  const [entry = ''] = await signedParts(repay);
  return entry;
};
const signedParts = async (payment: Payment, smaller?: readonly bigint[]) => {
  const parts = await testnet.prepareNet(owner, await callFor(noView, payment), DAY, smaller);
  return Promise.all(parts.map((part) => signNet(part, sign(part.payload))));
};

test('prepares a payment that its owner signs, and sends it', async () => {
  await testnet.fund(owner);
  const { xdr, payload } = await testnet.prepare(owner, await callFor(noView, repay));
  const receipt = await testnet.submit(signTransaction(xdr, owner, sign(payload)));
  expect(receipt.hash).toMatch(/^[0-9a-f]{64}$/);
  expect(fake.sent).toEqual([{ source: owner, method: 'repay' }]);

  const trust = await testnet.prepare(owner, {
    trust: 'USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
  });
  await testnet.submit(signTransaction(trust.xdr, owner, sign(trust.payload)));
  expect(fake.sent[1]).toEqual({ source: owner, method: '' });
});

test('refuses a signature of somebody else', async () => {
  await testnet.fund(owner);
  const { xdr, payload } = await testnet.prepare(owner, await callFor(noView, repay));
  const stranger = sign(payload, Keypair.random());
  expect(() => signTransaction(xdr, owner, stranger)).toThrow();
  const [unsigned] = await testnet.prepareNet(owner, await callFor(noView, repay), DAY);
  if (!unsigned) throw new Error('there is nothing to sign');
  expect(await signNet(unsigned, stranger).catch(() => 'refused')).toBe('refused');
});

test('sends a net once, from an account that is not the borrower', async () => {
  const entry = await signedNet();
  expect(await testnet.rehearse(entry)).toBe('works');
  const { terms } = await testnet.sendNet(entry);
  expect(terms).toMatchObject({ owner, units: repay.units, loan: repay.loan });
  expect(fake.sent).toHaveLength(1);
  expect(fake.sent[0]?.source).not.toBe(owner);
  expect(await testnet.rehearse(entry)).toBe('used');
  expect(await testnet.sendNet(entry).catch(String)).toContain('ExistingValue');
});

test.each([
  [{ protocol: 'xoxno', account: '127' }, `hub1:${USDC}`, 'repay_debt_with_collateral', 1],
  [{ protocol: 'blend', pool: pools.testnet[0] }, USDC, 'submit_with_allowance', 2],
] as const)(
  'a loan can pay by itself, and its signature is good for nothing else: %p',
  async (loan, market, method, halves) => {
    const entries = await signedParts({ kind: 'offset', loan, owner, market, units: 100n }, [50n]);
    expect(entries).toHaveLength(2 * halves);
    const net = makeNet(parseWad('1.2'), entries);
    expect(checkNet(net)).toMatchObject({ loan, from: 'loan', units: 100n });
    expect(paymentsOf(net).map(({ entry }) => termsOf(entry).units)).toEqual([100n, 50n]);
    const answers = await testnet.misuse(net.entry);
    expect(answers.map(({ said }) => said === null)).toEqual([true, false, false, false]);
    // The same debt and number, but from the wallet, is another net.
    const fromWallet = await signedParts({ kind: 'repay', loan, owner, market, units: 40n });
    expect(() => makeNet(net.limit, [...entries, ...fromWallet])).toThrow('not for the same debt');
    await testnet.sendNet(net.entry);
    expect(fake.sent.map((sent) => sent.method)).toEqual([method]);
    expect(await testnet.rehearse(paymentsOf(net)[1]?.entry ?? '')).toBe('used');
  },
);

test.each(['XOXNO', 'Blend'])(
  'the signature of a net on %s is good for nothing else',
  async (name) => {
    const entry = name === 'Blend' ? (await netOnBlend()).entry : await signedNet();
    const refused = 'HostError: Error(Auth, InvalidAction)';
    expect(await testnet.misuse(entry)).toEqual([
      { what: 'as signed', said: null },
      { what: 'steal', said: refused },
      { what: 'take out', said: refused },
      { what: 'pay more', said: refused },
    ]);
    expect(fake.sent).toHaveLength(0);
  },
);

test('cancels a net with the number in its signature', async () => {
  const entry = await signedNet();
  const cancel = testnet.prepareCancel(entry);
  const signed = await signNet(cancel, sign(cancel.payload));
  await testnet.sendCancel(signed);
  expect(fake.sent).toHaveLength(1);
  expect(fake.sent[0]).toMatchObject({ method: 'transfer' });
  expect(await testnet.rehearse(entry)).toBe('used');
  // It moves nothing, so it is no net, and a net does not pass for one.
  expect(() => termsOf(signed)).toThrow();
  expect(await testnet.sendCancel(entry).catch(String)).toContain('does not cancel');
});

test('says why a net would not work', async () => {
  const entry = await signedNet();
  fake.refusal = 'HostError: Error(Contract, #10)\n\nEvent log';
  expect(await testnet.rehearse(entry)).toBe('short');
  fake.refusal = 'HostError: Error(Contract, #37)';
  expect(await testnet.rehearse(entry)).toBe('refused');
  fake.refusal = 'HostError: Error(Auth, InvalidAction)';
  expect(await testnet.rehearse(entry)).toBe('forged');
  fake.refusal = 'HostError: Error(Contract, #1212)';
  expect(await testnet.rehearse(entry)).toBe('auction');
  fake.ledger += DAY;
  expect(await testnet.rehearse(entry)).toBe('expired');
  const [unsigned] = await testnet.prepareNet(owner, await callFor(noView, repay), DAY);
  expect(await testnet.rehearse(unsigned?.entry ?? '')).toBe('forged');
});

/** A net on Blend, with its two halves for each amount. */
const netOnBlend = async (units = 100_0000000n, smaller?: readonly bigint[]) => {
  const [pool] = pools.testnet;
  const market = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
  const payment = { ...repay, loan: { protocol: 'blend', pool }, market, units } as const;
  const net = makeNet(parseWad('1.2'), await signedParts(payment, smaller));
  if (net.auction === undefined) throw new Error('there is no second half');
  return { ...net, auction: net.auction };
};

test('has a second half on Blend, and only one of them ever works', async () => {
  const net = await netOnBlend();
  expect(netFromText(netToText(net))).toEqual(net);
  expect(termsOf(net.auction)).toMatchObject({ stopsAuction: true, units: 100_0000000n });
  await testnet.sendNet(net.auction);
  expect(await testnet.rehearse(net.entry)).toBe('used');
  expect(await testnet.rehearse(net.auction)).toBe('used');
});

test('refuses two halves that are not the same repayment', async () => {
  const [net, other] = await Promise.all([netOnBlend(), netOnBlend(200_0000000n)]);
  // The number of each net is its own, so both could be paid.
  expect(() => checkNet({ ...net, auction: other.auction })).toThrow('not the same repayment');
  expect(() => checkNet({ ...net, auction: net.entry })).toThrow('not the same repayment');
  expect(() => checkNet({ entry: net.auction })).toThrow('only works during a liquidation');
});

test('takes four amounts, and no more', async () => {
  expect(paymentsOf(await netOnBlend(100n, [75n, 50n, 25n]))).toHaveLength(4);
  expect(await netOnBlend(100n, [75n, 50n, 25n, 10n]).catch(String)).toContain('too many');
});

test('has smaller amounts under the same number, and only one of them ever works', async () => {
  const net = await netOnBlend(100_0000000n, [25_0000000n, 50_0000000n]);
  expect(netFromText(netToText(net))).toEqual(net);
  const payments = paymentsOf(net);
  expect(payments.map(({ entry }) => termsOf(entry).units)).toEqual([
    100_0000000n,
    50_0000000n,
    25_0000000n,
  ]);
  const all = payments.flatMap(({ entry, auction = '' }) => [entry, auction]);
  expect(new Set(all.map((entry) => termsOf(entry).number)).size).toBe(1);
  await testnet.sendNet(payments[1]?.auction ?? '');
  for (const entry of all) expect(await testnet.rehearse(entry)).toBe('used');
});

test('refuses amounts that could be paid one after another, or that say something else', async () => {
  const [net, other] = await Promise.all([netOnBlend(100n, [50n]), netOnBlend(25n)]);
  const smaller = net.smaller ?? [];
  expect(() => checkNet({ ...net, smaller: [other] })).toThrow('not for the same debt');
  expect(() => checkNet({ ...net, smaller: [net] })).toThrow('out of order');
  expect(() => checkNet({ ...net, smaller: Array(4).fill(net) })).toThrow('too many');
  const auction = smaller[0]?.auction ?? '';
  expect(() => checkNet({ ...net, auction })).toThrow('not the same repayment');
  expect(() => makeNet(net.limit, [])).toThrow('incomplete');
  expect(() => makeNet(net.limit, [net.auction])).toThrow('only works during a liquidation');
  const twice = [net.entry, net.auction, net.auction];
  expect(() => makeNet(net.limit, twice)).toThrow('only works during a liquidation');
});

test('keeps a net as one line of text', async () => {
  const net = { limit: parseWad('1.25'), entry: await signedNet() };
  const text = netToText(net);
  expect(text).toMatch(/^[\w.=-]+$/);
  expect(netFromText(` ${text}\n`)).toEqual(net);
  expect(termsOf(net.entry).signed).toBe(true);
});

test('does not sign for longer than the network takes', async () => {
  const call = await callFor(noView, repay);
  for (const ledgers of [0, 1.5, LONGEST + 1]) {
    expect(await testnet.prepareNet(owner, call, ledgers).catch(String)).toContain('1 to 500000');
  }
  const other = Keypair.random().publicKey();
  expect(await testnet.prepareNet(other, call, DAY).catch(String)).toContain('somebody else');
});

test('waits for an account that friendbot promised, and says when it cannot have one', async () => {
  fake.friendbotIsEarly = true;
  await testnet.fund(owner);
  expect(fake.accounts.has(owner)).toBe(true);
  const entry = await signedNet();
  fake.friendbotIsDown = true;
  expect(await testnet.sendNet(entry).catch(() => 'failed')).toBe('failed');
  // The next try starts over.
  fake.friendbotIsDown = false;
  expect((await testnet.sendNet(entry)).hash).not.toBe('');
});

test('sends a net again when it fails in a ledger, and not forever', async () => {
  await testnet.sendNet(await signedNet());
  const entry = await signedNet();
  fake.fails = 'the first time';
  await testnet.sendNet(entry);
  expect(fake.sent).toHaveLength(3);
  const other = await signedNet();
  fake.fails = 'in a ledger';
  expect(await testnet.sendNet(other).catch(String)).toContain('FAILED');
  expect(fake.sent).toHaveLength(7);
});

test('asks for more than a call needs now, because others use the same market', async () => {
  await testnet.fund(owner);
  const { xdr: text } = await testnet.prepare(owner, await callFor(noView, repay));
  const { tx } = xdr.TransactionEnvelope.fromXdr(text, 'base64').value as xdr.TransactionV1Envelope;
  if (tx.ext.type !== 'sorobanData') throw new Error('it calls no contract');
  const { resources, resourceFee } = tx.ext.value;
  expect([resources.instructions, resources.diskReadBytes, resources.writeBytes]).toEqual([
    1_300, 130, 13,
  ]);
  expect(resourceFee).toBe(130n);

  // Never more than the network takes, or it would refuse the transaction every time.
  fake.most = 1_100;
  const tight = createTestnet({ url: fake.url, allowHttp: true, pause: 1 });
  const { xdr: other } = await tight.prepare(owner, await callFor(noView, repay));
  const { tx: capped } = xdr.TransactionEnvelope.fromXdr(other, 'base64')
    .value as xdr.TransactionV1Envelope;
  expect(capped.ext.type === 'sorobanData' && capped.ext.value.resources.instructions).toBe(1_100);
});

test('sends a net even when the server does not say how much the network takes', async () => {
  fake.hidesTheMost = true;
  const entry = await signedNet();
  await testnet.sendNet(entry);
  expect(await testnet.rehearse(entry)).toBe('used');
});

test('asks a server again when it does not answer, and then says what it said', async () => {
  const entry = await signedNet();
  fake.hiccups = 3;
  expect(await testnet.rehearse(entry)).toBe('works');
  fake.hiccups = 100;
  expect(await testnet.rehearse(entry).catch(String)).toBe('SendError: try later');
});

test('signs nothing but what was asked for, whatever the server proposes', async () => {
  const call = await callFor(noView, repay);
  const EURC = 'CCUUDM434BMZMYWYDITHFXHDMIVTGGD6T2I5UKNX5BSLXLW7HVR4MCGZ';
  for (const other of [
    { ...repay, units: repay.units * 2n },
    { ...repay, loan: { protocol: 'xoxno', account: '128' } },
    { ...repay, market: `hub1:${EURC}` },
    { ...repay, loan: { protocol: 'blend', pool: pools.testnet[0] }, market: USDC },
  ] as const) {
    fake.proposes = await callFor(noView, other);
    expect(await testnet.prepareNet(owner, call, DAY).catch(String)).toContain('asked for');
  }
  fake.proposes = call;
  expect(await testnet.prepareNet(owner, call, DAY)).toHaveLength(1);
});

test('says when the network refuses a transaction, and when it fails', async () => {
  await testnet.fund(owner);
  const { xdr, payload } = await testnet.prepare(owner, await callFor(noView, repay));
  const signed = signTransaction(xdr, owner, sign(payload));
  fake.fails = 'at once';
  expect(await testnet.submit(signed).catch(String)).toContain('did not take it: ERROR');
  fake.fails = 'in a ledger';
  expect(await testnet.submit(signed).catch(String)).toContain('FAILED');
});
