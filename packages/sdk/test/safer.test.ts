import { expect, test } from 'bun:test';
import { NOBODY, recordedNetwork } from '../../web/test/network.ts';
import {
  createSafer,
  formatWad,
  healthFactor,
  parseWad,
  repaymentFor,
  riskOf,
  type ValuedLoan,
} from '../src/index.ts';
import { withRepayment } from '../src/math.ts';

const safer = createSafer({ transport: recordedNetwork() });
const valued = async (): Promise<ValuedLoan[]> => {
  const { loans } = await safer.loansOf(NOBODY);
  return loans.filter((loan) => loan.status === 'valued');
};

test('says how far each price can move, the shortest move first', async () => {
  const [loan] = await valued();
  if (!loan) throw new Error('there is a loan');
  const { health, liquidatable, moves } = riskOf(loan);
  expect(formatWad(health ?? 0n, 4)).toBe('1.4545');
  expect(liquidatable).toBe(false);
  expect(moves.length).toBeGreaterThan(0);
  const distances = moves.map(({ distance }) => distance);
  expect(distances).toEqual(distances.toSorted((a, b) => (a < b ? -1 : 1)));
  expect(moves.every(({ name, age }) => name.length < 20 && age >= 0)).toBe(true);
});

test('says what to repay for a health, and that it is right', async () => {
  for (const loan of await valued()) {
    const now = riskOf(loan).health ?? 0n;
    const goal = now + parseWad('0.2');
    const repay = repaymentFor(loan, goal);
    if (!repay) throw new Error('something is owed');
    const after = healthFactor(withRepayment(loan.position, repay.market, repay.amount));
    const [first] = loan.position.debt.filter(({ market }) => market === repay.market);
    // One debt may not be enough, and then it is all of that one.
    expect(after === null || after >= goal || repay.amount === first?.amount).toBe(true);
    expect(repaymentFor(loan, now)).toBeNull();
  }
});

test('says nothing about a loan that owes nothing', async () => {
  const [loan] = await valued();
  if (!loan) throw new Error('there is a loan');
  const paid = { ...loan, position: { ...loan.position, debt: [] } };
  expect(riskOf(paid)).toEqual({ health: null, liquidatable: false, moves: [] });
  expect(repaymentFor(paid, parseWad('2'))).toBeNull();
});

test('reads a loan on XOXNO by its number', async () => {
  expect((await safer.xoxnoLoan(0n))?.id).toBe('xoxno-0');
});

test('refuses what is no address, before it asks anybody', async () => {
  const network = recordedNetwork();
  const other = createSafer({ transport: network });
  expect(await other.loansOf('GABC').catch(String)).toContain('not a Stellar address');
  expect(await other.follow('GABC').next().catch(String)).toContain('not a Stellar address');
  expect(network.calls).toEqual([]);
});

test('follows a loan through a failure, until somebody stops it', async () => {
  const network = recordedNetwork();
  let looks = 0;
  const flaky = createSafer({
    transport: {
      latestLedger: () => network.latestLedger(),
      simulate: (call) =>
        looks === 1 ? Promise.reject(new Error('down')) : network.simulate(call),
    },
  });
  const stop = new AbortController();
  const seen: boolean[] = [];
  for await (const look of flaky.follow(NOBODY, { every: 1, signal: stop.signal })) {
    seen.push(look.ok);
    if (++looks === 3) stop.abort();
  }
  expect(seen).toEqual([true, false, true]);
});

test('stops at once while it waits', async () => {
  const stop = new AbortController();
  const following = safer.follow(NOBODY, { every: 60_000, signal: stop.signal });
  await following.next();
  const next = following.next();
  stop.abort();
  expect(await next).toEqual({ done: true, value: undefined });
});

test('reads mainnet unless told otherwise, and asks nothing before it has to', () => {
  expect(createSafer().network).toBe('mainnet');
  expect(createSafer({ network: 'testnet', onFailure: () => undefined }).network).toBe('testnet');
});
