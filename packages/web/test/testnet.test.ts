import { afterEach, describe, expect, test } from 'bun:test';
import { createPosition, parseWad } from '@akkuea/safer-core';
import { ActError, ask, checkLoan, fetchLoans, LookupError, rehearse } from '../src/client/api.ts';
import { exampleLookup } from '../src/client/example.ts';
import { firstPlan } from '../src/client/risk.ts';
import {
  aMoment,
  cancelNet,
  change,
  isOver,
  lacksFor,
  loanOf,
  openPractice,
  paidBy,
  payNow,
  problemOf,
  signAhead,
  signerOf,
  stepsOf,
  type Asker,
  type StepDone,
} from '../src/client/testnet.ts';
import { WalletError, type Signer } from '../src/client/wallet.ts';
import { stringify } from '../src/shared/json.ts';
import type { ValuedLoan } from '../src/shared/loans.ts';
import { loanIdFrom, loanIdOf, type Ask } from '../src/shared/testnet.ts';
import { nets, practiceNetwork } from './practice.ts';

const signer: Signer = {
  kind: 'practice',
  address: 'GABC',
  transaction: ({ xdr }) => Promise.resolve({ xdr, signature: 'signed' }),
  authorization: () => Promise.resolve('signed'),
};
const HASH = 'a'.repeat(64);

/** Answers like the server, and keeps what it was asked. */
function server() {
  const { act } = practiceNetwork();
  const asked: Ask[] = [];
  const asker = ((what: Ask) => {
    asked.push(what);
    return act(what);
  }) as unknown as Asker;
  return { asked, asker };
}
const loan = (source: ValuedLoan['source']) =>
  ({ ...exampleLookup(1_800_000_000).loans[0], source }) as ValuedLoan;
const onXoxno = loan({ protocol: 'xoxno', account: '127' });
const onBlend = loan({
  protocol: 'blend',
  pool: 'C',
  name: 'Test',
  borrowing: true,
  supplying: true,
});

test('opens a practice loan, one signature at a time', async () => {
  const { asker } = server();
  const told: [readonly StepDone[], boolean][] = [];
  const id = await openPractice(
    signer,
    'xoxno',
    (done, signing) => told.push([done, signing]),
    asker,
  );
  expect(id).toBe('xoxno-127');
  expect(told.at(-1)).toEqual([
    [
      { step: 'fund' },
      { step: 'trust', hash: HASH },
      { step: 'supply', hash: HASH },
      { step: 'borrow', hash: HASH },
    ],
    false,
  ]);
});

test('tries a step again when somebody else got in the way, and not forever', async () => {
  const failing = (times: number) => {
    let left = times;
    let isOpen = false;
    const toSign = { xdr: 'AAAA', payload: 'AAAA' };
    return ((what: Ask) => {
      if (what.do === 'practice') {
        return Promise.resolve(
          isOpen ? { step: 'done', loan: 'xoxno-127' } : { step: 'supply', toSign },
        );
      }
      if (left-- > 0) return Promise.reject(new ActError('refused', 'FAILED'));
      isOpen = true;
      return Promise.resolve({ hash: HASH });
    }) as unknown as Asker;
  };
  const nothing = () => undefined;
  const now = () => aMoment(0);
  expect(await openPractice(signer, 'xoxno', nothing, failing(5), now)).toBe('xoxno-127');
  const failed = await openPractice(signer, 'xoxno', nothing, failing(6), now).catch(problemOf);
  expect(failed).toEqual({ why: 'refused', said: 'FAILED' });

  // A copy asks for its health each time.
  const { asked, asker } = server();
  await openPractice(signer, 'xoxno', nothing, asker, now, parseWad('1.5'));
  const steps = asked.filter((ask) => ask.do === 'practice');
  expect(steps.every(({ like }) => like === parseWad('1.5'))).toBe(true);
});

test('pays a plan now, and signs one for later', async () => {
  const { asked, asker } = server();
  const plan = firstPlan(onXoxno.position);
  if (!plan) throw new Error('the example has a debt');
  let told = 0;
  const tell = () => told++;
  expect(await payNow(signer, onXoxno, plan, tell, asker)).toBe(HASH);
  const wish = { limit: parseWad('1.25'), days: 14, half: true, from: 'wallet' } as const;
  expect(await signAhead(signer, onBlend, plan, wish, tell, asker)).toBe('waiting');
  expect(await cancelNet(signer, 'waiting', tell, asker)).toBe(HASH);
  expect(await change(signer, 'fall', loanOf(onBlend), tell, asker)).toBe(HASH);
  expect(told).toBe(4);
  const { market, amount } = plan;
  expect(asked).toMatchObject([
    { do: 'pay', kind: 'repay', loan: { protocol: 'xoxno', account: '127' }, market, amount },
    { do: 'send', signature: 'signed', owner: 'GABC' },
    { do: 'net', loan: { protocol: 'blend', pool: 'C' }, market, amount, days: 14, half: true },
    { do: 'seal', signatures: ['signed'], limit: wish.limit },
    { do: 'cancel', net: 'waiting' },
    { do: 'drop', signature: 'signed' },
    { do: 'fall', loan: { protocol: 'blend', pool: 'C' }, owner: 'GABC' },
    { do: 'send', signature: 'signed' },
  ]);
});

test('signs for a loan that pays by itself, and knows what it lacks for that', async () => {
  const { asked, asker } = server();
  const plan = firstPlan(onXoxno.position);
  if (!plan) throw new Error('the example has a debt');
  const wish = { limit: parseWad('1.25'), days: 14, half: true, from: 'loan' } as const;
  await signAhead(signer, onXoxno, plan, wish, () => undefined, asker);
  expect(asked[0]).toMatchObject({ do: 'net', half: false, fromLoan: { limit: wish.limit } });

  const { collateral, debt } = onXoxno.position;
  const holding = (amount: bigint) => {
    const held = { market: plan.market, asset: 'C', amount, value: amount, weighted: amount / 2n };
    return { position: createPosition({ collateral: [...collateral, held], debt }) };
  };
  expect(lacksFor(onXoxno, plan)).toBe(plan.amount);
  expect(lacksFor(holding(plan.amount / 4n), plan)).toBe(plan.amount - plan.amount / 4n);
  // A deposit comes back a hair smaller, and that is all that it can pay.
  const nearly = holding(plan.amount - 1n);
  expect(lacksFor(nearly, plan)).toBe(0n);
  expect(paidBy(nearly, plan, { from: 'loan' })).toBe(plan.amount - 1n);
  expect(paidBy(nearly, plan, { from: 'wallet' })).toBe(plan.amount);
  expect(paidBy(holding(plan.amount * 2n), plan, { from: 'loan' })).toBe(plan.amount);
});

test('tries again when somebody else was in the same ledger, but not with a wallet that asks', async () => {
  const unlucky = (times: number) => {
    let left = times;
    return ((what: Ask) => {
      if (what.do !== 'send') return Promise.resolve({ xdr: 'AAAA', payload: 'AAAA' });
      return left-- > 0
        ? Promise.reject(new ActError('refused', 'transaction abc: FAILED'))
        : Promise.resolve({ hash: HASH });
    }) as unknown as Asker;
  };
  const nothing = () => undefined;
  const now = () => aMoment(0);
  const fall = (by: Signer, times: number) =>
    change(by, 'fall', loanOf(onBlend), nothing, unlucky(times), now).catch(problemOf);
  expect(await fall(signer, 3)).toBe(HASH);
  expect(await fall(signer, 4)).toMatchObject({ why: 'refused' });
  expect(await fall({ ...signer, kind: 'varial' }, 1)).toMatchObject({ why: 'refused' });
});

test('signs twice when a liquidation may have begun by then', async () => {
  const half = { entry: 'AAAA', expires: 1, xdr: 'AAAA', payload: 'AAAA' };
  const asked: Ask[] = [];
  const asker = ((what: Ask) => {
    asked.push(what);
    return Promise.resolve(what.do === 'net' ? [half, half] : { net: 'both' });
  }) as unknown as Asker;
  const plan = firstPlan(onBlend.position);
  if (!plan) throw new Error('the example has a debt');
  const wish = { limit: parseWad('1.2'), days: 7, half: false, from: 'wallet' } as const;
  expect(await signAhead(signer, onBlend, plan, wish, () => undefined, asker)).toBe('both');
  expect(asked.at(-1)).toMatchObject({ do: 'seal', signatures: ['signed', 'signed'] });
});

test('splits a payment in two, and the second one waits halfway to liquidation', () => {
  const wish = { limit: parseWad('1.2'), twice: true };
  const steps = stepsOf({ amount: 11n }, wish);
  expect(steps).toEqual([
    { limit: parseWad('1.2'), amount: 6n },
    { limit: parseWad('1.1'), amount: 5n },
  ]);
  const one = stepsOf({ amount: 11n }, { ...wish, twice: false });
  expect(one).toEqual([{ limit: parseWad('1.2'), amount: 11n }]);
});

test('names a loan and finds it again', () => {
  for (const known of [onXoxno, onBlend].map(loanOf)) {
    expect(loanIdFrom(loanIdOf(known))).toEqual(known);
  }
});

test('stops looking once a net has nothing left to do', () => {
  const over = Object.values(nets).filter(isOver);
  expect(over.map(({ state }) => state)).toEqual(['sent', 'used', 'expired']);
});

describe('the server', () => {
  const real = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = real;
  });
  const answering = (body: string, status = 200) => {
    const asked: string[] = [];
    globalThis.fetch = ((path: string) => {
      asked.push(path);
      return Promise.resolve(new Response(body, { status }));
    }) as unknown as typeof fetch;
    return asked;
  };

  test('is asked in the right place', async () => {
    const lookup = exampleLookup(1_800_000_000);
    const asked = answering(stringify(lookup));
    expect(await fetchLoans('7')).toEqual(lookup);
    await fetchLoans('testnet/7');
    await ask({ do: 'look', net: 'x' });
    await checkLoan({ network: 'mainnet', loan: loanOf(onXoxno), owner: null });
    expect(asked).toEqual(['/api/loans', '/api/testnet/loans', '/api/act', '/api/check']);
  });

  test('says what went wrong, in words that the page knows', async () => {
    const failing = async () =>
      problemOf(await ask({ do: 'look', net: 'x' }).catch((e: unknown) => e));
    answering('{"error":"refused","reason":"no"}', 422);
    expect(await failing()).toEqual({ why: 'refused', said: 'no' });
    answering('{"error":"busy"}', 503);
    expect(await failing()).toEqual({ why: 'busy' });
    answering('<html>', 500);
    expect(await failing()).toEqual({ why: 'unreachable' });
    const error: unknown = await fetchLoans('7').catch((e: unknown) => e);
    expect((error as LookupError).failure).toBe('unreachable');
    const check = { network: 'mainnet', loan: loanOf(onXoxno), owner: null } as const;
    expect(await checkLoan(check).catch(() => 'no')).toBe('no');
    const plan = { kind: 'repay', market: 'C', amount: 1n } as const;
    expect(await rehearse({ ...check, ...plan }).catch(() => 'no')).toBe('no');
    globalThis.fetch = (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
    expect(await failing()).toEqual({ why: 'unreachable' });
  });

  test('is not to blame for a wallet, or for a mistake of ours', async () => {
    expect(problemOf(new WalletError('rejected'))).toEqual({ why: 'rejected' });
    expect(problemOf(new ActError('busy'))).toEqual({ why: 'busy' });
    expect(problemOf(new TypeError('oh'))).toEqual({ why: 'unreachable' });
    // A server has no browser to keep a key in.
    for (const kind of ['practice', 'varial'] as const) {
      expect(await signerOf(kind).catch(() => 'no')).toBe('no');
    }
  });
});
