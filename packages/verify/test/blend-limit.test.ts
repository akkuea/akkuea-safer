import { describe, expect, test } from 'bun:test';
import {
  pools,
  readBlendPool,
  readBlendState,
  type BlendState,
  type Reserve,
} from '@akkuea/safer-blend';
import { ContractError, replay, snapshot, type View } from '@akkuea/safer-soroban';
import { borrowLimit, checkLimit, staysHealthy } from '../src/blend-limit.ts';
import borrower from './fixtures/blend-borrower.json';

const POOL = 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF';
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

describe('borrowLimit', () => {
  test('is the last amount that keeps health at the 1.0000100 the pool asks for', () => {
    // 1000 supplied counts as 800, so the debt may reach 800 / 1.00001 = 799.9920000...
    const limit = borrowLimit(state(1000_0000000n, 100_0000000n), 0);
    expect(limit).toBe(699_9920000n);
    expect(staysHealthy(state(1000_0000000n, 100_0000000n), 0, 699_9920001n)).toBeFalse();
  });

  test('does not exist when the position is already past it', () => {
    expect(borrowLimit(state(100_0000000n, 100_0000000n), 0)).toBeNull();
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
  const check = (view: View) => checkLimit(view, { pool: POOL, user: USER }, start);

  test('reports what the pool said on each side of the limit', async () => {
    expect(await check(poolAnswering('accepts', 1205))).toEqual({
      asset: XLM,
      limit: 699_9920000n,
      atLimit: 'healthy',
      pastLimit: 'unhealthy',
    });
  });

  test('predicts to one unit where a real pool stops, from what testnet answered', async () => {
    const id = {
      pool: pools.testnet[0],
      user: 'CAUQ2FTIJILV7YKDSCIXRGB5X5EUTPYGFRGXU6NWKN3CMGSLHQMG772M',
    };
    const { value } = await snapshot(replay(borrower), async (view, ledger) => {
      const pool = await readBlendPool(view, id.pool);
      return checkLimit(view, id, await readBlendState(view, ledger, pool, id.user));
    });
    expect(value).toMatchObject({ limit: 502731298n, atLimit: 'healthy', pastLimit: 'unhealthy' });
  });

  test('does not take a refusal for another reason as an answer about health', async () => {
    expect(await check(poolAnswering(1207, null))).toMatchObject({
      atLimit: { stoppedBy: 1207 },
      pastLimit: { stoppedBy: null },
    });
  });

  test('knows that the token is only asked to pay once health has passed', async () => {
    expect(await check(poolAnswering(10, 1205))).toMatchObject({ atLimit: 'healthy' });
  });
});
