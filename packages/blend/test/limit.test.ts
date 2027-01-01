import { describe, expect, test } from 'bun:test';
import { ContractError, replay, snapshot, type View } from '@akkuea/safer-soroban';
import { checkLimit, isHealthy, limitOf, take } from '../src/limit.ts';
import { pools } from '../src/deployments.ts';
import { readBlendState, type BlendState, type Reserve } from '../src/state.ts';
import mainnet from '../../verify/test/fixtures/blend-mainnet.json';
import testnet from '../../verify/test/fixtures/blend-testnet.json';

const POOL = 'CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const USER = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

const reserve: Reserve = {
  asset: XLM,
  decimals: 7,
  collateralFactor: 8_000_000n,
  liabilityFactor: 10_000_000n,
  supplyRate: 10n ** 12n,
  debtRate: 10n ** 12n,
  price: 1_0000000n,
  priceObservedAt: 0,
};
const state = (collateral: bigint, debt: bigint): BlendState => ({
  priceDecimals: 7,
  reserves: new Map([[0, reserve]]),
  collateral: new Map([[0, collateral]]),
  debt: new Map([[0, debt]]),
});

const borrow = { action: 'borrow', index: 0 } as const;
const withdraw = { action: 'withdraw', index: 0 } as const;

describe('limitOf', () => {
  const start = state(1000_0000000n, 100_0000000n);

  test('is the last borrow that keeps health at the 1.0000100 the pool asks for', () => {
    // 1000 supplied counts as 800, so the debt may reach 800 / 1.00001 = 799.9920000...
    expect(limitOf(start, borrow)).toBe(699_9920000n);
    expect(isHealthy(take(start, borrow, 699_9920001n))).toBeFalse();
  });

  test('is the last withdrawal that does the same', () => {
    // The 100 owed need 100.001 of weighted collateral, which is 125.00125 supplied.
    expect(limitOf(start, withdraw)).toBe(874_9987500n);
    expect(isHealthy(take(start, withdraw, 874_9987501n))).toBeFalse();
  });

  test('does not exist when the position is already past it', () => {
    expect(limitOf(state(100_0000000n, 100_0000000n), borrow)).toBeNull();
  });

  test('does not exist when everything can be withdrawn', () => {
    expect(limitOf(state(1000_0000000n, 0n), withdraw)).toBeNull();
  });
});

describe('checkLimit', () => {
  const start = state(1000_0000000n, 100_0000000n);
  /** A pool that answers the two questions in the order they are asked. */
  const poolAnswering = (...codes: (number | 'accepts' | null)[]): View => {
    const queue = [...codes];
    return (call, decode) => {
      const code = queue.shift();
      if (code === undefined) throw new Error('asked too often');
      return code === 'accepts'
        ? Promise.resolve(decode(undefined as never))
        : Promise.reject(new ContractError(call, 1, code, 'refused'));
    };
  };
  const check = (view: View) => checkLimit(view, POOL, USER, start);

  test('reports what the pool said on each side of the limit', async () => {
    expect(await check(poolAnswering('accepts', 1205))).toEqual({
      ...borrow,
      asset: XLM,
      limit: 699_9920000n,
      atLimit: 'healthy',
      pastLimit: 'unhealthy',
    });
  });

  /** What `get_config` and `get_reserve_list` say, which the recordings leave out. */
  const poolOf = (pool: string, oracle: string, assets: readonly string[]) => ({
    pool,
    oracle,
    assets,
    priceDecimals: 7,
    borrowing: true,
    supplying: true,
    backstopShare: 0n,
  });
  const recorded = [
    {
      network: 'mainnet, for somebody who holds two assets and owes two',
      recording: mainnet,
      pool: poolOf(pools.mainnet[0], 'CCVTVW2CVA7JLH4ROQGP3CU4T3EXVCK66AZGSM4MUQPXAI4QHCZPOATS', [
        'CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA',
        'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75',
        'CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV',
      ]),
      limit: 5767177818n,
    },
    {
      network: 'testnet, for somebody who owes a few units of bitcoin',
      recording: testnet,
      pool: poolOf(pools.testnet[0], 'CAZOKR2Y5E2OSWSIBRVZMJ47RUTQPIGVWSAQ2UISGAVC46XKPGDG5PKI', [
        XLM,
        'CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE',
        'CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI',
        'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU',
      ]),
      limit: 322n,
    },
  ];
  test.each(recorded)(
    'predicts to one unit where the pool stopped on $network',
    async ({ recording, pool, limit }) => {
      const { value } = await snapshot(replay(recording), async (view, ledger) =>
        checkLimit(view, pool.pool, USER, await readBlendState(view, ledger, pool, USER)),
      );
      expect(value).toMatchObject({
        action: 'borrow',
        limit,
        atLimit: 'healthy',
        pastLimit: 'unhealthy',
      });
    },
  );

  test('does not take a refusal for another reason as an answer about health', async () => {
    // The borrow is refused for the pool's use, and the withdrawal for a reason it does not give.
    expect(await check(poolAnswering(1207, 1207, null, null))).toMatchObject({
      action: 'borrow',
      atLimit: { stoppedBy: 1207 },
      pastLimit: { stoppedBy: 1207 },
    });
  });

  test('asks about a withdrawal when the pool takes no more borrows', async () => {
    expect(await check(poolAnswering(1207, 1207, 'accepts', 1205))).toMatchObject({
      ...withdraw,
      limit: 874_9987500n,
      atLimit: 'healthy',
      pastLimit: 'unhealthy',
    });
  });

  test('knows that the smallest collateral is only checked once health has passed', async () => {
    expect(await check(poolAnswering(1224, 1205))).toMatchObject({ atLimit: 'healthy' });
  });

  test('knows that the token is only asked to pay once health has passed', async () => {
    expect(await check(poolAnswering(10, 1205))).toMatchObject({ atLimit: 'healthy' });
  });
});
