import { afterEach, beforeEach, expect, test } from 'bun:test';
import { parseWad } from '@akkuea/safer-core';
import { Keypair } from '@stellar/stellar-sdk';
import {
  callFor,
  createTestnet,
  DAY,
  LONGEST,
  netFromText,
  netToText,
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
  const unsigned = await testnet.prepareNet(owner, await callFor(noView, repay), DAY);
  return signNet(unsigned, sign(unsigned.payload));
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
  const unsigned = await testnet.prepareNet(owner, await callFor(noView, repay), DAY);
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
  fake.ledger += DAY;
  expect(await testnet.rehearse(entry)).toBe('expired');
  const { entry: unsigned } = await testnet.prepareNet(owner, await callFor(noView, repay), DAY);
  expect(await testnet.rehearse(unsigned)).toBe('refused');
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

test('says when the network refuses a transaction, and when it fails', async () => {
  await testnet.fund(owner);
  const { xdr, payload } = await testnet.prepare(owner, await callFor(noView, repay));
  const signed = signTransaction(xdr, owner, sign(payload));
  fake.fails = 'at once';
  expect(await testnet.submit(signed).catch(String)).toContain('did not take it: ERROR');
  fake.fails = 'in a ledger';
  expect(await testnet.submit(signed).catch(String)).toContain('FAILED');
});
