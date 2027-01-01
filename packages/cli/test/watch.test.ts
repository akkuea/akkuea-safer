import { expect, test } from 'bun:test';
import {
  netToText,
  SendError,
  termsOf,
  type Rehearsal,
  type SafetyNet,
  type Testnet,
} from '@akkuea/safer-actions';
import { parseWad } from '@akkuea/safer-core';
import { encode } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';
import { Address, inspectAuthEntry, xdr } from '@stellar/stellar-sdk';
import { unsigned } from '../../actions/test/fake.ts';
import { network } from '../../actions/test/network.ts';
import { sameDebt } from '../../actions/src/authorize.ts';
import { offsetXoxno, xoxnoAmounts } from '../../actions/src/payment.ts';
import { watch } from '../src/watch.ts';

const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const USDC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const entry = unsigned(
  NOBODY,
  new xdr.InvokeContractArgs({
    contractAddress: new Address(controllers.testnet).toScAddress(),
    functionName: 'repay',
    args: [encode.address(NOBODY), encode.u64(127n), xoxnoAmounts(`hub1:${USDC}`, 100_0000000n)],
  }),
).toXdr('base64');

/** Watches a recorded loan with a health of 1.1203, while a net goes through these states. */
const watching = (limit: string, ...states: (Rehearsal | Error)[]) =>
  watchingNet({ limit: parseWad(limit), entry }, ...states);

async function watchingNet(net: SafetyNet, ...states: (Rehearsal | Error)[]) {
  const said: string[] = [];
  const testnet: Pick<Testnet, 'reads' | 'rehearse' | 'sendNet'> = {
    reads: network({ owes: true }),
    rehearse: () => {
      const state = states.shift() ?? 'used';
      return state instanceof Error ? Promise.reject(state) : Promise.resolve(state);
    },
    sendNet: () => Promise.resolve({ hash: 'abc', ledger: 2, value: null, terms: {} as never }),
  };
  const text = netToText(net);
  const end = await watch(testnet, [text], { every: 1, say: (line) => said.push(line) });
  return { said, end };
}

test('says what it watches, and goes on until there is nothing left', async () => {
  const { said, end } = await watching(
    '1.1',
    'works',
    'short',
    new SendError('it is down'),
    'expired',
  );
  expect(said).toEqual([
    'Watching XOXNO account 127 on testnet. It repays 100.00 when health is below 1.10, until ledger 0.',
    'Health 1.1203',
    "Health 1.1203, but the borrower's wallet does not hold enough to pay it",
    'Could not look: it is down',
  ]);
  expect(end).toEqual({
    ok: false,
    text: 'This safety net has expired. The borrower can sign another.\n',
  });
});

test('pays the smaller amount when the wallet holds less, and says so', async () => {
  const half = sameDebt(
    xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64'),
    termsOf(entry),
    50_0000000n,
  );
  const { said, end } = await watchingNet(
    { limit: parseWad('1.13'), entry, smaller: [{ entry: half.toXdr('base64') }] },
    'short',
    'works',
  );
  expect(said[0]).toContain('It repays 100.00 when health is below 1.13, or 50.00 if the wallet');
  expect(end.text).toContain('Repaid 50.00.');
});

test('says when a loan pays by itself, and when it no longer can', async () => {
  const { contract, method, args = [] } = offsetXoxno('127', NOBODY, `hub1:${USDC}`, 100_0000000n);
  const call = new xdr.InvokeContractArgs({
    contractAddress: new Address(contract).toScAddress(),
    functionName: method,
    args: [...args],
  });
  const own = { limit: parseWad('1.1'), entry: unsigned(NOBODY, call).toXdr('base64') };
  const { said } = await watchingNet(own, 'refused', 'short', 'expired');
  expect(said[0]).toContain('It repays 100.00 with collateral of the loan itself when health');
  expect(said[1]).toContain('the loan no longer holds enough of what it owes');
  expect(said[2]).toBe(said[1] ?? '');
});

test('repays when health falls below the limit', async () => {
  const { said, end } = await watching('1.13', 'works');
  expect(said).toHaveLength(1);
  expect(end).toEqual({
    ok: true,
    text: 'Repaid 100.00. Health went from 1.1203 to 1.1203.\nhttps://stellar.expert/explorer/testnet/tx/abc\n',
  });
});

test('does not take something else for a safety net', async () => {
  const say = () => undefined;
  expect(await watch({} as Testnet, ['hello'], { every: 1, say }).catch(String)).toContain(
    'not a safety net',
  );
});

test('looks a single time when something else repeats it', async () => {
  const reads = network({ owes: true });
  const text = netToText({ limit: parseWad('1.1'), entry });
  const look = (rehearse: Testnet['rehearse']) =>
    watch({ reads, rehearse } as Testnet, [text], { every: 1, once: true, say: () => undefined });
  expect(await look(() => Promise.resolve('works'))).toEqual({ ok: true, text: 'Health 1.1203\n' });
  // Whatever repeats it has to hear that nothing protects the loan.
  expect((await look(() => Promise.resolve('short'))).ok).toBe(false);
  expect((await look(() => Promise.resolve('auction'))).text).toContain('liquidation has begun');
  expect((await look(() => Promise.resolve('expired'))).ok).toBe(false);
  expect((await look(() => Promise.resolve('used'))).ok).toBe(true);
  expect(await look(() => Promise.reject(new Error('down'))).catch(String)).toContain('down');
});

/** Watches with somebody to tell. Each look takes the next state, and the last one is that it expired. */
async function telling(
  {
    limit = '1.1',
    once = false,
    warn,
    until = entry,
  }: { limit?: string; once?: boolean; warn?: string; until?: string },
  states: (Rehearsal | Error)[],
  arrives: (text: string) => boolean = () => true,
) {
  const heard: string[] = [];
  const said: string[] = [];
  const testnet: Pick<Testnet, 'reads' | 'rehearse' | 'sendNet'> = {
    reads: network({ owes: true }),
    rehearse: () => {
      const state = states.shift() ?? 'expired';
      return state instanceof Error ? Promise.reject(state) : Promise.resolve(state);
    },
    sendNet: () => Promise.resolve({ hash: 'abc', ledger: 2, value: null, terms: {} as never }),
  };
  const end = await watch(testnet, [netToText({ limit: parseWad(limit), entry: until })], {
    every: 1,
    once,
    warn: warn === undefined ? undefined : parseWad(warn),
    say: (line) => said.push(line),
    tell: (text) => {
      if (!arrives(text)) return Promise.reject(new Error('nobody answered'));
      heard.push(text);
      return Promise.resolve();
    },
  });
  return { heard, said, end };
}

test('tells whoever is away that the limit is close, once, and that it is over', async () => {
  const { heard, said } = await telling({}, ['works', 'works', 'works']);
  expect(heard).toEqual([
    'Watching XOXNO account 127 on testnet. It repays 100.00 when health is below 1.10, until ledger 0.',
    'Your XOXNO account 127: health is 1.1203. Its safety net pays below 1.10.',
    'Your XOXNO account 127: This safety net has expired. The borrower can sign another.',
  ]);
  expect(said[1]).toBe('Alerts work. The next one is when health is below 1.155, or it pays.');
});

test('says a day before that a net is about to end', async () => {
  const { sequence } = await network({}).latestLedger();
  const ending = async (ledgers: number, once = false) => {
    const signed = inspectAuthEntry(xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64'));
    const credentials = xdr.SorobanCredentials.sorobanCredentialsAddressV2(
      new xdr.SorobanAddressCredentials({
        address: new Address(NOBODY).toScAddress(),
        nonce: signed.nonce ?? 0n,
        signatureExpirationLedger: sequence + ledgers,
        signature: xdr.ScVal.scvVoid(),
      }),
    );
    const until = new xdr.SorobanAuthorizationEntry({
      credentials,
      rootInvocation: signed.invocation,
    }).toXdr('base64');
    const { heard } = await telling({ once, until }, ['works', 'works']);
    return heard.filter((text) => text.includes('stops working'));
  };
  expect(await ending(3 * 720)).toEqual([
    'Your XOXNO account 127: its safety net stops working in about 3 hours. Sign another one if you still want it.',
  ]);
  expect((await ending(720))[0]).toContain('about 1 hour.');
  expect((await ending(5))[0]).toContain('less than an hour');
  expect(await ending(2 * 17_280)).toEqual([]);
  expect(await ending(720, true)).toEqual([]);
});

test('warns where they asked, and not before', async () => {
  const far = await telling({ warn: '1.12' }, ['works']);
  expect(far.heard.join()).not.toContain('health is 1.1203');
  const near = await telling({ warn: '1.13' }, ['works']);
  expect(near.heard.join()).toContain('health is 1.1203');
  expect(await telling({ warn: '1.1' }, []).catch(String)).toContain('already pays below 1.10');
});

test('tells what it paid, and that nothing protects the loan now', async () => {
  const { heard, end } = await telling({ limit: '1.13' }, ['works']);
  expect(heard).toHaveLength(2);
  expect(heard[1]).toStartWith('Your XOXNO account 127: Repaid 100.00. Health went from 1.1203');
  expect(heard[1]).toEndWith('/tx/abc\nThat safety net is used up now.');
  expect(end.ok).toBe(true);
});

test('tells when the net would not pay, and when nobody can look', async () => {
  const down = Array.from({ length: 12 }, () => new SendError('it is down'));
  const { heard } = await telling({}, ['short', 'short', ...down]);
  expect(heard.slice(1, -1)).toEqual([
    "Your XOXNO account 127: its safety net would not pay now, because the borrower's wallet does not hold enough to pay it. Health 1.1203.",
    'Your XOXNO account 127: the last 10 looks failed, so nobody may be watching it from here.',
  ]);
  const less = await telling({}, down.slice(0, 9));
  expect(less.heard).toHaveLength(2);
});

test('pays though no alert arrives, and then says that nobody heard', async () => {
  const { said, end } = await telling({ limit: '1.13' }, ['works'], () => false);
  expect(end.text).toStartWith('Repaid 100.00.');
  expect(end.ok).toBe(false);
  expect(said.slice(1)).toEqual(
    Array.from({ length: 4 }, () => 'Could not send an alert: nobody answered'),
  );
});

test('with one look it tells what matters, and fails when that did not arrive', async () => {
  const near = await telling({ once: true }, ['works']);
  expect(near.heard).toEqual([
    'Your XOXNO account 127: health is 1.1203. Its safety net pays below 1.10.',
  ]);
  expect(near.end.ok).toBe(true);
  expect((await telling({ once: true }, ['works'], () => false)).end.ok).toBe(false);
  // Whoever repeats it would hear the same at every look, for ever.
  expect((await telling({ once: true }, ['used'])).heard).toEqual([]);
  const broken = await telling({ once: true }, ['refused']);
  expect(broken.heard[0]).toContain('the protocol would refuse it now');
  expect(broken.end.ok).toBe(false);
});

/** Watches two nets of the recorded loan. Each one that is sent changes what the loan holds, in thousandths. */
async function inSteps(limits: [string, string], lifts: bigint) {
  let holds = 1000n;
  const said: string[] = [];
  const sent: string[] = [];
  let looks = 0;
  const testnet: Pick<Testnet, 'reads' | 'rehearse' | 'sendNet'> = {
    reads: {
      latestLedger: () => network({ owes: true, holds }).latestLedger(),
      simulate: (...call) => network({ owes: true, holds }).simulate(...call),
    },
    rehearse: () => Promise.resolve(++looks > 5 ? 'expired' : 'works'),
    sendNet: (paid) => {
      sent.push(paid);
      holds = lifts;
      return Promise.resolve({ hash: 'abc', ledger: 2, value: null, terms: {} as never });
    },
  };
  const other = sameDebt(
    xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64'),
    termsOf(entry),
    50_0000000n,
  ).toXdr('base64');
  const [low, high] = limits.map(parseWad);
  const texts = [
    netToText({ limit: low ?? 0n, entry: other }),
    netToText({ limit: high ?? 0n, entry }),
  ];
  const end = await watch(testnet, texts, { every: 1, say: (line) => said.push(line) });
  return { said, end, sent: sent.map((paid) => (paid === entry ? 'high' : 'low')) };
}

test('pays in steps: the highest limit first, and the next only if health is still low', async () => {
  const enough = await inSteps(['1.125', '1.13'], 1100n);
  expect(enough.sent).toEqual(['high']);
  expect(enough.said[0]?.split('\n')).toHaveLength(2);
  expect(enough.said[1]).toStartWith('Repaid 100.00. Health went from 1.1203 to 1.2323.');
  expect(enough.end).toEqual({
    ok: false,
    text: 'This safety net has expired. The borrower can sign another.\n',
  });
  const both = await inSteps(['1.125', '1.13'], 1000n);
  expect(both.sent).toEqual(['high', 'low']);
  expect(both.end.ok).toBe(true);
  expect(both.end.text).toContain('Repaid 50.00.');
});

test('wants something to watch', async () => {
  const say = () => undefined;
  expect(await watch({} as Testnet, [], { every: 1, say }).catch(String)).toContain('say which');
});
