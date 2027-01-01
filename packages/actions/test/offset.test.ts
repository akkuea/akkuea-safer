import { describe, expect, test } from 'bun:test';
import { createPosition, parseWad, type Leg } from '@akkuea/safer-core';
import { pools } from '@akkuea/safer-blend';
import { checkOffset, lowestOf, NetError, readLoan, type Offset } from '../src/index.ts';
import { lendsOf } from '../src/offset.ts';
import { network } from './network.ts';

const USDC = 'hub1:CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const LUMENS = 'hub1:CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
/** It owes about 1,005 dollars against XLM, with a health of 1.1203 before any reserve. */
const offset = (dollars: string): Offset => ({
  loan: { protocol: 'xoxno', account: '127' },
  owner: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
  market: USDC,
  amount: parseWad(dollars),
});
const holding = (reserve: bigint) => network({ owes: true, reserve });

describe('the lowest health at which a loan can pay by itself', () => {
  test('is lower the more it pays', async () => {
    // XOXNO lends 68.47 on what counts for 75.12 in health, so without a reserve it would be 1.0971.
    const [little, more] = await Promise.all([
      lowestOf(holding(300n), offset('30')),
      lowestOf(holding(300n), offset('300')),
    ]);
    expect(little).toBeGreaterThan(more ?? 0n);
    expect(little).toBeLessThan(parseWad('1.0971'));
    expect(more).toBeGreaterThan(parseWad('1'));
  });

  test('is none for a loan that holds less of it, or nothing', async () => {
    expect(await lowestOf(holding(10n), offset('11'))).toBeNull();
    expect(await lowestOf(holding(0n), offset('1'))).toBeNull();
    const elsewhere = { ...offset('1'), market: 'hub1:C' };
    expect(await lowestOf(holding(10n), elsewhere)).toBeNull();
    // It holds XLM, and owes none.
    const lumens = { ...offset('1'), market: LUMENS };
    expect(await lowestOf(holding(10n), lumens)).toBeNull();
  });
});

test('a net that the protocol would refuse at its limit is never signed', async () => {
  const reads = holding(300n);
  const lowest = await checkOffset(reads, offset('300'), parseWad('1.10'));
  expect(lowest).toBe((await lowestOf(reads, offset('300'))) ?? 0n);
  // Right there it would be refused too.
  const same = checkOffset(reads, offset('300'), lowest);
  await expect(same).rejects.toThrow(/refuse it when health is below 1\.\d\d\. Pay more/);
  expect(await checkOffset(reads, offset('300'), lowest + 1n)).toBe(lowest);
  const tight = checkOffset(reads, offset('10'), parseWad('1.05'));
  await expect(tight).rejects.toThrow('choose a higher limit');
  const empty = checkOffset(holding(0n), offset('10'), parseWad('1.10'));
  await expect(empty).rejects.toThrow(NetError);
});

test('XOXNO lends what it wrote down for each account, rounded down', async () => {
  const { account } = await readLoan(holding(300n), offset('1').loan, 'G');
  const lends = await lendsOf(holding(300n), offset('1').loan, account.position);
  const [lumens, dollars] = account.position.collateral;
  expect(lends.get(LUMENS)).toBe(((lumens?.value ?? 0n) * 6_847n) / 10_000n);
  expect(lends.get(USDC)).toBe(((dollars?.value ?? 0n) * 7_600n) / 10_000n);
  // One that the account does not have backs nothing.
  const without = await lendsOf(holding(0n), offset('1').loan, account.position);
  expect(without.get(USDC)).toBe(0n);
});

test('Blend lends what the collateral counts for, and a hair less', async () => {
  const leg: Leg = {
    market: 'C',
    asset: 'C',
    amount: parseWad('100'),
    value: parseWad('100'),
    weighted: parseWad('95'),
  };
  const position = createPosition({ collateral: [leg], debt: [] });
  const loan = { protocol: 'blend', pool: pools.testnet[0] } as const;
  const lends = (await lendsOf(network({}), loan, position)).get('C') ?? 0n;
  expect(lends).toBe((parseWad('95') * 10n ** 18n) / 1_000010000000000000n);
});
