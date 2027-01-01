import { describe, expect, test } from 'bun:test';
import { healthFactor, PriceUnavailableError } from '@akkuea/safer-core';
import { encode, snapshot } from '@akkuea/safer-soroban';
import { frozenNetwork, type Answers } from '@akkuea/safer-soroban/testing';
import { xdr } from '@stellar/stellar-sdk';
import { readBlendAccount, readBlendHoldings, readBlendPool } from '../src/index.ts';

const POOL = 'CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q';
const ORACLE = 'CAZOKR2Y5E2OSWSIBRVZMJ47RUTQPIGVWSAQ2UISGAVC46XKPGDG5PKI';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const USER = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const NOW = 1_800_000_000;
const DAY = 24 * 60 * 60;

const { address, i128, struct, u32, u64, vec } = encode;
const shares = (entries: [number, bigint][]) =>
  xdr.ScVal.scvMap(
    entries.map(([key, value]) => new xdr.ScMapEntry({ key: u32(key), val: i128(value) })),
  );
const quote = (price: bigint, timestamp: number) =>
  struct({ price: i128(price), timestamp: u64(BigInt(timestamp)) });

/** One reserve, held as collateral and owed, with factors of 80% and 100%. */
const answers = (overrides: Answers = {}): Answers => ({
  [`${POOL} get_positions`]: struct({
    collateral: shares([[0, 200_0000000n]]),
    liabilities: shares([[0, 100_0000000n]]),
    supply: shares([[1, 5n]]),
  }),
  [`${POOL} get_reserve_list`]: vec([address(XLM)]),
  [`${POOL} get_config`]: struct({
    oracle: address(ORACLE),
    status: u32(0),
    bstop_rate: u32(2_000_000),
  }),
  [`${POOL} get_reserve`]: struct({
    config: struct({ decimals: u32(7), c_factor: u32(8_000_000), l_factor: u32(10_000_000) }),
    data: struct({ b_rate: i128(10n ** 12n), d_rate: i128(10n ** 12n) }),
  }),
  [`${ORACLE} decimals`]: u32(14),
  [`${ORACLE} lastprice`]: quote(25n * 10n ** 12n, NOW - DAY),
  ...overrides,
});

const read = (overrides?: Answers) =>
  snapshot(frozenNetwork({ sequence: 1, closedAt: NOW }, answers(overrides)), (view, ledger) =>
    readBlendAccount(view, ledger, { pool: POOL, user: USER }),
  );

test('reads a position and the age of its price', async () => {
  const { value } = await read();
  expect(healthFactor(value.position)).toBe(1_600000000000000000n);
  expect(value.prices).toEqual([{ asset: XLM, usd: 250000000000000000n, observedAt: NOW - DAY }]);
  expect(value.reportedHealth).toBeUndefined();
});

test('reads a user the pool does not know as an empty position', async () => {
  const nobody = struct({ collateral: shares([]), liabilities: shares([]), supply: shares([]) });
  const { value } = await read({ [`${POOL} get_positions`]: nobody });
  expect(healthFactor(value.position)).toBeNull();
  expect(value.prices).toEqual([]);
});

test('still knows the amounts when there is no price', async () => {
  const network = frozenNetwork(
    { sequence: 1, closedAt: NOW },
    answers({ [`${ORACLE} lastprice`]: xdr.ScVal.scvVoid() }),
  );
  const { value } = await snapshot(network, async (view) =>
    readBlendHoldings(view, await readBlendPool(view, POOL), USER),
  );
  expect(value).toEqual({
    collateral: [{ market: XLM, asset: XLM, amount: 200_000000000000000000n }],
    debt: [{ market: XLM, asset: XLM, amount: 100_000000000000000000n }],
  });
});

test.each([
  [1, { borrowing: true, supplying: true }],
  [3, { borrowing: false, supplying: true }],
  [4, { borrowing: false, supplying: false }],
])('says what a pool in status %i lets people do', async (status, expected) => {
  const network = frozenNetwork(
    { sequence: 1, closedAt: NOW },
    answers({
      [`${POOL} get_config`]: struct({
        oracle: address(ORACLE),
        status: u32(status),
        bstop_rate: u32(0),
      }),
    }),
  );
  const { value } = await snapshot(network, (view) => readBlendPool(view, POOL));
  expect(value).toMatchObject(expected);
});

describe('refuses to value a position', () => {
  const reason = async (overrides: Answers) =>
    read(overrides).then(
      () => 'nothing thrown',
      (error: unknown) => error,
    );

  test('at a price the pool would find too old', async () => {
    const error = await reason({ [`${ORACLE} lastprice`]: quote(1n, NOW - DAY - 1) });
    expect(error).toBeInstanceOf(PriceUnavailableError);
    expect(error).toMatchObject({ asset: XLM });
  });

  test.each([
    ['missing', xdr.ScVal.scvVoid()],
    ['zero', quote(0n, NOW)],
  ])('at a %s price', async (_, answer) => {
    expect(await reason({ [`${ORACLE} lastprice`]: answer })).toBeInstanceOf(PriceUnavailableError);
  });

  test('in a reserve the pool does not list', async () => {
    expect(await reason({ [`${POOL} get_reserve_list`]: vec([]) })).toBeInstanceOf(RangeError);
  });
});
