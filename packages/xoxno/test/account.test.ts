import { expect, test } from 'bun:test';
import { healthFactor, parseWad, PriceUnavailableError } from '@akkuea/safer-core';
import { encode, snapshot } from '@akkuea/safer-soroban';
import { frozenNetwork, type Answers } from '@akkuea/safer-soroban/testing';
import { xdr } from '@stellar/stellar-sdk';
import { readXoxnoAccount } from '../src/index.ts';

const CONTROLLER = 'CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const USDC = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
const RAY = 10n ** 27n;
const NOW = 1_800_000_000;

const { address, bool, i128, struct, u32, u64, vec } = encode;
const market = (hub: number, asset: string) => struct({ hub_id: u32(hub), asset: address(asset) });
const positions = (entries: [xdr.ScVal, xdr.ScVal][]) =>
  xdr.ScVal.scvMap(entries.map(([key, val]) => new xdr.ScMapEntry({ key, val })));
const state = (index: bigint, price: string, valid = true) =>
  struct({
    supply_index: i128(index),
    borrow_index: i128(index),
    price_wad: i128(parseWad(price)),
    price_timestamp: u64(BigInt(NOW - 60)),
    valid: bool(valid),
    error_code: valid ? xdr.ScVal.scvVoid() : u32(210),
  });

/** XLM supplied with an 80% threshold, and USDC owed in two hubs. */
const answers = (overrides: Answers = {}): Answers => ({
  [`${CONTROLLER} get_account_positions`]: vec([
    positions([
      [
        market(1, XLM),
        struct({ scaled_amount: i128(5000n * RAY), liquidation_threshold: u32(8000) }),
      ],
    ]),
    positions([
      [market(1, USDC), struct({ scaled_amount: i128(100n * RAY) })],
      [market(2, USDC), struct({ scaled_amount: i128(600n * RAY) })],
    ]),
  ]),
  [`${CONTROLLER} get_market_indexes_detailed`]: vec([
    state(RAY, '0.2'),
    state(RAY, '1'),
    state((RAY * 11n) / 10n, '1'),
  ]),
  [`${CONTROLLER} get_health_factor`]: i128(1_052631578947368421n),
  ...overrides,
});

const read = async (overrides?: Answers) => {
  const network = frozenNetwork({ sequence: 1, closedAt: NOW }, answers(overrides));
  const id = { controller: CONTROLLER, account: 7n };
  return (await snapshot(network, (view) => readXoxnoAccount(view, id))).value;
};

test('keeps the same asset in two hubs apart, each with its own interest', async () => {
  const { position, prices, reportedHealth } = await read();
  expect(position.debt.map(({ market: id, amount }) => [id, amount])).toEqual([
    [`hub1:${USDC}`, parseWad('100')],
    [`hub2:${USDC}`, parseWad('660')],
  ]);
  expect(healthFactor(position)).toBe(1_052631578947368421n);
  expect(reportedHealth).toBe(1_052631578947368421n);
  expect(prices.map(({ asset }) => asset)).toEqual([XLM, USDC]);
});

test('reads the largest i128 as having no debt', async () => {
  const { reportedHealth } = await read({
    [`${CONTROLLER} get_health_factor`]: i128(2n ** 127n - 1n),
  });
  expect(reportedHealth).toBeNull();
});

test('reads an account that does not exist as an empty position', async () => {
  const { position, reportedHealth } = await read({
    [`${CONTROLLER} get_account_positions`]: vec([positions([]), positions([])]),
  });
  expect(healthFactor(position)).toBeNull();
  expect(reportedHealth).toBeNull();
});

test('refuses a price that the controller rejects', async () => {
  const error = await read({
    [`${CONTROLLER} get_market_indexes_detailed`]: vec([
      state(RAY, '0.2', false),
      state(RAY, '1'),
      state(RAY, '1'),
    ]),
  }).catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(PriceUnavailableError);
  expect(String(error)).toContain('oracle error 210');
});

test('refuses an answer that leaves a market out', async () => {
  const error = await read({
    [`${CONTROLLER} get_market_indexes_detailed`]: vec([state(RAY, '0.2')]),
  }).catch(String);
  expect(error).toContain(`left out market hub1:${USDC}`);
});
