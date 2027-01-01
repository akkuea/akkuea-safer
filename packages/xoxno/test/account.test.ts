import { expect, test } from 'bun:test';
import { healthFactor, parseWad, PriceUnavailableError, WAD } from '@akkuea/safer-core';
import {
  anyLedger,
  ContractError,
  encode,
  replay,
  snapshot,
  type Transport,
  type View,
} from '@akkuea/safer-soroban';
import { frozenNetwork, type Answers } from '@akkuea/safer-soroban/testing';
import { xdr } from '@stellar/stellar-sdk';
import {
  controllers,
  marketId,
  marketOfId,
  readLiquidationCurve,
  readSpokeOf,
  readXoxnoAccount,
  readXoxnoAccounts,
  readXoxnoAccountsOf,
  readXoxnoBalances,
  readXoxnoRates,
  vaults,
} from '../src/index.ts';
import account127 from './fixtures/xoxno-127.json';
import account24 from './fixtures/xoxno-24.json';
import mainnet from './fixtures/xoxno-mainnet.json';

const CONTROLLER = 'CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const USDC = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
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
        struct({
          scaled_amount: i128(5000n * RAY),
          liquidation_threshold: u32(8000),
          liquidation_bonus: u32(900),
        }),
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

/** Accounts as `bun run verify` recorded them. The one on mainnet lost its number. */
test.each([
  ['one collateral and one debt', controllers.testnet, 127n, account127],
  ['four debts, two of them in the same asset', controllers.testnet, 24n, account24],
  ['five collaterals and two debts, on mainnet', controllers.mainnet, 0n, mainnet],
])(
  "equals the controller's health factor to the last digit: %s",
  async (_, controller, account, recording) => {
    const { value } = await snapshot(replay(recording), (view) =>
      readXoxnoAccount(view, { controller, account }),
    );
    const { reportedHealth } = value;
    expect(reportedHealth).toBeGreaterThan(WAD);
    expect(healthFactor(value.position)).toBe(reportedHealth ?? null);
  },
);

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

test('still knows the amounts when the controller rejects a price', async () => {
  const rejected = vec([state(RAY, '0.2', false), state(RAY, '1'), state((RAY * 11n) / 10n, '1')]);
  const network = frozenNetwork(
    { sequence: 1, closedAt: NOW },
    answers({ [`${CONTROLLER} get_market_indexes_detailed`]: rejected }),
  );
  const { value } = await snapshot(network, (view) => readXoxnoAccounts(view, CONTROLLER, [7n]));
  expect(value).toEqual([
    {
      refused: new PriceUnavailableError(XLM, 'oracle error 210'),
      holdings: {
        collateral: [{ market: `hub1:${XLM}`, asset: XLM, amount: parseWad('5000') }],
        debt: [
          { market: `hub1:${USDC}`, asset: USDC, amount: parseWad('100') },
          { market: `hub2:${USDC}`, asset: USDC, amount: parseWad('660') },
        ],
      },
    },
  ]);
});

test('reads several accounts and asks for the markets that they share only once', async () => {
  const network = frozenNetwork({ sequence: 1, closedAt: NOW }, answers());
  const asked: string[] = [];
  const counting: Transport = {
    latestLedger: () => network.latestLedger(),
    simulate: (call) => {
      asked.push(call.method);
      return network.simulate(call);
    },
  };
  const { value } = await snapshot(counting, async (view) => {
    const earlier = await readXoxnoBalances(view, { controller: CONTROLLER, account: 7n });
    return readXoxnoAccounts(view, CONTROLLER, [7n, 8n], [earlier]);
  });
  const alone = await read();
  const bonuses = { [`hub1:${XLM}`]: 900 };
  expect(value).toEqual([
    { account: alone, bonuses },
    { account: alone, bonuses },
  ]);
  expect(asked.filter((method) => method === 'get_market_indexes_detailed')).toHaveLength(1);
});

test('lists the accounts of an address, but not without end', async () => {
  const held = [30, 7, 12];
  const network: Transport = {
    latestLedger: () => Promise.resolve({ sequence: 1, closedAt: NOW }),
    simulate({ method, args = [] }) {
      const index = args[1]?.type === 'scvU32' ? args[1].u32 : 0;
      return Promise.resolve({
        ledger: 1,
        value: u32(method === 'balance' ? held.length : (held[index] ?? 0)),
      });
    },
  };
  const list = async (limit?: number) =>
    (await snapshot(network, (view) => readXoxnoAccountsOf(view, CONTROLLER, NOBODY, limit))).value;
  expect(await list()).toEqual({ accounts: [7n, 12n, 30n], total: 3 });
  expect(await list(2)).toEqual({ accounts: [7n, 30n], total: 3 });
});

test('reads what a market charges and pays, and knows a market by its name', async () => {
  const key = marketOfId('hub3:CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75');
  expect(marketId(key)).toBe('hub3:CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75');
  expect(() => marketOfId('USDC')).toThrow('not a market: USDC');
  const network = frozenNetwork(
    { sequence: 1, closedAt: 1 },
    {
      [`${vaults.mainnet} get_borrow_rate`]: encode.i128(80_000000000000000000000000n + 1n),
      [`${vaults.mainnet} get_deposit_rate`]: encode.i128(30_000000000000000000000000n + 1n),
    },
  );
  expect(await readXoxnoRates(anyLedger(network), vaults.mainnet, key)).toEqual({
    collateral: 30_000000000000000n,
    debt: 80_000000000000001n,
  });
});

test('refuses an answer that leaves a market out', async () => {
  const error = await read({
    [`${CONTROLLER} get_market_indexes_detailed`]: vec([state(RAY, '0.2')]),
  }).catch(String);
  expect(error).toContain(`left out market hub1:${USDC}`);
});

test('reads how the group of an account is liquidated', async () => {
  const id = { controller: CONTROLLER, account: 7n };
  const network = frozenNetwork(
    { sequence: 1, closedAt: NOW },
    {
      [`${CONTROLLER} get_account_attributes`]: struct({ spoke_id: u32(3), mode: u32(0) }),
      [`${CONTROLLER} get_spoke`]: struct({
        is_deprecated: bool(false),
        liquidation_target_hf_wad: i128(parseWad('1.15')),
        hf_for_max_bonus_wad: i128(parseWad('0.9')),
        liquidation_bonus_factor_bps: u32(1500),
      }),
    },
  );
  const { value } = await snapshot(network, async (view) => {
    const spoke = await readSpokeOf(view, id);
    return { spoke, curve: await readLiquidationCurve(view, CONTROLLER, spoke ?? 0) };
  });
  expect(value).toEqual({
    spoke: 3,
    curve: { targetHealth: parseWad('1.15'), lowestHealth: parseWad('0.9'), growth: 1500 },
  });
});

test('knows that an account that does not exist has no group', async () => {
  const id = { controller: CONTROLLER, account: 7n };
  const refusing =
    (error: Error): View =>
    () =>
      Promise.reject(error);
  const call = { contract: CONTROLLER, method: 'get_account_attributes' };
  expect(await readSpokeOf(refusing(new ContractError(call, 1, 24, 'not found')), id)).toBeNull();
  expect(await readSpokeOf(refusing(new Error('down')), id).catch(String)).toContain('down');
});
