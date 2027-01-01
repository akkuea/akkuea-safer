import { expect, test } from 'bun:test';
import { formatWad, healthFactor, interestOf } from '@akkuea/safer-core';
import type { Transport } from '@akkuea/safer-soroban';
import { createReader } from '../src/reader.ts';
import type { ValuedLoan } from '../src/loans.ts';
import { altered, NOBODY, noPrice, recordedNetwork, refused } from '../../web/test/network.ts';

const everything = { kind: 'address', address: NOBODY } as const;

test('finds the loans of an address in both protocols, as they were on mainnet', async () => {
  const { loans, leftOut, network } = await createReader(recordedNetwork(), 'mainnet')(everything);
  expect({ network, leftOut }).toEqual({ network: 'mainnet', leftOut: 0 });
  expect(loans.map(({ id, source }) => [id, source])).toEqual([
    ['xoxno-0', { protocol: 'xoxno', account: '0' }],
    [
      'blend-CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO',
      {
        protocol: 'blend',
        pool: 'CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO',
        name: 'Fixed v2.1',
        borrowing: true,
        supplying: true,
      },
    ],
  ]);
  const [xoxno, blend] = loans as [ValuedLoan, ValuedLoan];
  expect(formatWad(healthFactor(xoxno.position) ?? 0n, 4)).toBe('1.4545');
  expect(xoxno.reportedHealth).toBe(healthFactor(xoxno.position));
  expect(blend.reportedHealth).toBeUndefined();
  const names = Object.values(xoxno.names).sort();
  expect(names).toEqual(['EURC', 'PYUSD', 'USDC', 'USDT0', 'USST']);
  expect(Object.values(blend.names).sort()).toEqual(['EURC', 'USDC', 'XLM']);
});

test('reads one account by its number', async () => {
  const read = createReader(recordedNetwork(), 'mainnet');
  const { loans } = await read({ kind: 'account', account: '0' });
  expect(loans.map(({ id }) => id)).toEqual(['xoxno-0']);
});

test('asks only once for what does not change', async () => {
  const network = recordedNetwork();
  let time = 0;
  const read = createReader(network, 'mainnet', { now: () => time });
  const constant = () =>
    network.calls.filter((call) => /^(symbol|get_config|get_reserve_list)/.test(call)).length;
  await read(everything);
  const first = constant();
  await read(everything);
  expect(constant()).toBe(first);
  // A pool can be paused, so its settings are asked for again.
  time = 6 * 60 * 1000;
  await read(everything);
  expect(constant()).toBe(first + 2);
});

test.each([
  ['blend', 'lastprice', () => noPrice],
  ['xoxno', 'get_market_indexes_detailed', refused],
] as const)('keeps the amounts when %s has no price', async (protocol, method, answer) => {
  const network = altered(recordedNetwork(), method, answer);
  const { loans } = await createReader(network, 'mainnet')(everything);
  const loan = loans.find(({ source }) => source.protocol === protocol);
  if (loan?.status !== 'unpriced') throw new Error('expected a loan without a price');
  expect(loans.filter(({ status }) => status === 'valued')).toHaveLength(1);
  expect(loan.holdings.debt.length).toBeGreaterThan(0);
  expect(loan.holdings.debt.every(({ amount }) => amount > 0n)).toBe(true);
  expect(Object.keys(loan.names)).toContain(loan.asset);
});

test('knows what interest does to each loan, and does without it when nobody says', async () => {
  const { loans } = await createReader(recordedNetwork(), 'mainnet')(everything);
  const [xoxno, blend] = loans as [ValuedLoan, ValuedLoan];
  for (const { position, rates } of [xoxno, blend]) {
    if (!rates) throw new Error('expected rates');
    expect(Object.keys(rates.debt)).toEqual(position.debt.map(({ market }) => market));
    expect(Object.keys(rates.collateral)).toEqual(position.collateral.map(({ market }) => market));
    expect(interestOf(position, rates)?.debt).toBeGreaterThan(0n);
  }
  expect(Object.values(xoxno.rates?.debt ?? {})[0]).toBe(80_000000000000000n);

  const working = recordedNetwork();
  const silent = (failure: () => Promise<never>): Transport => ({
    ...working,
    simulate: (call) => (call.method.endsWith('_rate') ? failure() : working.simulate(call)),
  });
  const one = { kind: 'account', account: '0' } as const;
  const down = createReader(
    silent(() => Promise.reject(new Error('down'))),
    'mainnet',
  );
  const late = createReader(
    silent(() => new Promise(() => undefined)),
    'mainnet',
    { patience: 1 },
  );
  for (const read of [down, late]) {
    const [loan] = (await read(one)).loans;
    expect(loan?.status).toBe('valued');
    expect(loan).not.toHaveProperty('rates');
  }
});

test('does not turn a failure into an empty answer', async () => {
  const broken = { ...recordedNetwork(), simulate: () => Promise.reject(new Error('down')) };
  const failure = await createReader(broken, 'mainnet')(everything).catch(String);
  expect(failure).toContain('down');
});
