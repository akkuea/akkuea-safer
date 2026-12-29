import { expect, test } from 'bun:test';
import { networks } from '@akkuea/safer-soroban';
import {
  Account,
  Keypair,
  Operation,
  scValToNative,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';
import { checkEvidence, type Kept } from '../src/rescues.ts';
import kept from '../src/evidence.json' with { type: 'json' };

const all = kept as Kept[];
const [fall, net, otherFall, otherNet, auction, called] = all as [
  Kept,
  Kept,
  Kept,
  Kept,
  Kept,
  Kept,
];

test('the rescues in the README are what we say, without asking anybody', () => {
  const said = checkEvidence(all);
  expect(said).toHaveLength(3);
  expect(said[2]).toContain('somebody opened a liquidation');
});

test.each<[string, Kept[]]>([
  ['another transaction with the same name', [fall, { ...net, envelope: otherNet.envelope }]],
  ['one that failed', [{ ...fall, result: 'AAAAAAAAAAD/////AAAAAAAAAAA=' }, net]],
  ['a rescue before the fall', [{ ...fall, ledger: net.ledger }, net]],
  ['the fall of somebody else', [{ ...otherFall, ledger: 1, rescue: net.rescue }, net]],
  ['a rescue without a safety net', [net, { ...fall, ledger: 1e9 }]],
  ['a liquidation and a plain net', [{ ...auction, rescue: net.rescue, ledger: 1 }, net]],
  ['something else in its place', [fall]],
  ['a fall where a net should be', [auction, { ...auction, part: 'net', ledger: 1e9 }]],
  ['the wrong half', [{ ...auction, part: 'fall' }, called]],
])('does not take %s', (_, parts) => {
  expect(() => checkEvidence(parts)).toThrow();
});

test('does not take a rescue that the borrower did not sign', () => {
  const { passphrase } = networks.testnet;
  const thief = Keypair.random();
  const [original] = TransactionBuilder.fromXdr(net.envelope, passphrase).operations;
  if (original?.type !== 'invokeHostFunction') throw new Error('a net calls a contract');
  const { func, auth: [entry] = [] } = original;
  if (entry?.credentials.type !== 'sorobanCredentialsAddressV2')
    throw new Error('nobody signed it');

  /** A transaction of the thief, with a name and a signature that fit. */
  const sending = (auth: xdr.SorobanAuthorizationEntry[]) => {
    const transaction = new TransactionBuilder(new Account(thief.publicKey(), '1'), {
      fee: '100',
      networkPassphrase: passphrase,
    })
      .addOperation(Operation.invokeHostFunction({ func, auth }))
      .setTimeout(0)
      .build();
    transaction.sign(thief);
    const hash = Buffer.from(transaction.hash()).toString('hex');
    return () => checkEvidence([fall, { ...net, hash, envelope: transaction.toXdr() }]);
  };
  expect(sending([entry])()).toHaveLength(1);
  expect(sending([])).toThrow('no single authorization');

  const [half] = scValToNative(entry.credentials.addressV2.signature) as {
    signature: Uint8Array;
  }[];
  const signature = Buffer.from(half?.signature ?? []).toString('hex');
  const blank = Buffer.from(entry.toXdr()).toString('hex').replace(signature, '0'.repeat(128));
  const unsigned = xdr.SorobanAuthorizationEntry.fromXdr(Buffer.from(blank, 'hex'));
  expect(sending([unsigned])).toThrow('not signed by the borrower');
});
