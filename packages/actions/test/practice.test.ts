import { describe, expect, test } from 'bun:test';
import { pools } from '@akkuea/safer-blend';
import { parseWad } from '@akkuea/safer-core';
import { encode, replay, type Transport } from '@akkuea/safer-soroban';
import { Address, scValToNative, xdr } from '@stellar/stellar-sdk';
import {
  blendCall,
  fallOf,
  isDue,
  lookAfter,
  nextPracticeStep,
  readHealth,
  settlementOf,
  type NetTerms,
  type Rehearsal,
} from '../src/index.ts';
import blend from '../../verify/test/fixtures/blend-testnet.json';
import { transfer, unsigned } from './fake.ts';
import { network } from './network.ts';

const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const USDC = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
const loan = { protocol: 'xoxno', account: '127' } as const;
describe('the way to a practice loan', () => {
  const next = (progress: Parameters<typeof network>[0]) =>
    nextPracticeStep(network(progress), 'xoxno', NOBODY);

  test('goes on from wherever somebody is', async () => {
    expect(await next({})).toEqual({ step: 'fund' });
    expect((await next({ xlm: 1n })).step).toBe('trust');
    expect((await next({ xlm: 1n, trusts: true })).step).toBe('supply');
    const all = { xlm: 1n, trusts: true, supplied: true };
    expect(await next({ ...all, owes: true })).toEqual({ step: 'done', loan });
  });

  test('goes to a group of XOXNO that can still lend', async () => {
    const groupFor = async (lent: Record<number, bigint>) => {
      const step = await next({ xlm: 1n, trusts: true, lent });
      return step.step === 'supply' ? step.call.args?.[2]?.value : step.step;
    };
    expect(await groupFor({})).toBe(1);
    expect(await groupFor({ 1: 9_950n })).toBe(2);
    expect(await groupFor({ 1: 9_950n, 2: 10_000n })).toBe(3);
    expect(await groupFor({ 1: 10_000n, 2: 10_000n, 3: 10_000n })).toBe(1);
  });

  test('counts the interest that a group is owed, because its limit does', async () => {
    // What testnet had on 30 December 2026: 9,891 dollars and 1% of interest, of 10,000.
    const step = await next({ xlm: 1n, trusts: true, lent: { 1: 9_891n }, interest: 10n });
    if (step.step !== 'supply') throw new Error(step.step);
    expect(step.call.args?.[2]?.value).toBe(2);
  });

  test('opens another account when the group of the first one cannot lend any more', async () => {
    const all = { xlm: 1n, trusts: true, supplied: true };
    const step = await next({ ...all, lent: { 1: 10_000n } });
    if (step.step !== 'supply') throw new Error(step.step);
    expect(step.call.args?.[2]?.value).toBe(2);
    expect((await next({ ...all, spoke: 2, lent: { 1: 10_000n } })).step).toBe('borrow');
    // With nowhere to go, the contract says it.
    const full = { 1: 10_000n, 2: 10_000n, 3: 10_000n };
    expect((await next({ ...all, lent: full })).step).toBe('borrow');
    expect((await next({ ...all, lent: full, owes: true })).step).toBe('done');
  });

  test('borrows enough to be interesting, and no more', async () => {
    const step = await next({ xlm: 1n, trusts: true, supplied: true });
    if (step.step !== 'borrow') throw new Error(step.step);
    const amounts = scValToNative(step.call.args?.[2] ?? encode.nothing) as [unknown, bigint][];
    // What counts of the collateral is worth 1,125.61 dollars, and health is to be 1.30.
    expect(amounts[0]?.[1]).toBeGreaterThan(865_0000000n);
    expect(amounts[0]?.[1]).toBeLessThan(866_0000000n);
  });

  test('starts over in the same account once the loan was paid back', async () => {
    const all = { xlm: 1n, trusts: true, supplied: true, owes: true };
    // Nothing is owed but the interest of some seconds, and the account has all of its collateral.
    const again = await next({ ...all, still: 1n });
    if (again.step !== 'borrow') throw new Error(again.step);
    const [[, units] = []] = scValToNative(again.call.args?.[2] ?? encode.nothing) as [
      unknown,
      bigint,
    ][];
    // One dollar less than whoever owes nothing.
    expect(units).toBeGreaterThan(864_0000000n);
    expect(units).toBeLessThan(865_0000000n);

    // Part of the collateral left in an earlier fall, so it goes back in first.
    const less = await next({ ...all, holds: 10n, still: 0n });
    if (less.step !== 'supply') throw new Error(less.step);
    const [account, , [[, missing] = []]] = (less.call.args ?? []).slice(1).map(scValToNative) as [
      bigint,
      number,
      [unknown, bigint][],
    ];
    expect(account).toBe(127n);
    expect(Number(missing) / 1e7).toBeGreaterThan(250);
    expect(Number(missing) / 1e7).toBeLessThan(290);
  });

  test('gives the loan the health of another one, up or down', async () => {
    const all = { xlm: 1n, trusts: true, supplied: true, owes: true };
    const like = (health: string, progress = {}) =>
      nextPracticeStep(network({ ...all, ...progress }), 'xoxno', NOBODY, parseWad(health));
    const callOf = async (health: string, progress = {}) => {
      const step = await like(health, progress);
      if (step.step !== 'borrow') throw new Error(step.step);
      const [[, units] = []] = scValToNative(step.call.args?.[2] ?? encode.nothing) as [
        unknown,
        bigint,
      ][];
      return [step.call.method, Math.round(Number(units) / 1e7)];
    };
    // It is at 1.1203 with 1,004.73 dollars of debt.
    expect(await callOf('1.5')).toEqual(['repay', 254]);
    expect(await callOf('1.2', { still: 800n })).toEqual(['borrow', 134]);
    expect(await callOf('2', { owes: false })).toEqual(['borrow', 563]);
    // Near enough: prices move that much between two steps.
    expect((await like('1.4', { still: 800n })).step).toBe('done');
    for (const health of ['1.14', '10.01']) {
      expect(await like(health).catch(String)).toContain('cannot have that health');
    }
  });

  /** The next step on Blend, for the recorded loan or for somebody without one. */
  const nextOnBlend = (hasLoan: boolean) => {
    const reads = network({ xlm: 1n, trusts: true });
    const recorded = replay(blend);
    const onBlend: Transport = {
      latestLedger: () => recorded.latestLedger(),
      simulate: async (call) => {
        if (call.method === 'balance') {
          return { ...(await reads.simulate(call)), ledger: blend.ledger.sequence };
        }
        if (!hasLoan && call.method === 'get_positions') {
          const none = xdr.ScVal.scvMap([]);
          const value = encode.struct({ collateral: none, liabilities: none, supply: none });
          return { ledger: blend.ledger.sequence, value };
        }
        const seen = await recorded.simulate(call).catch(() => null);
        if (seen) return seen;
        const known: Record<string, xdr.ScVal> = {
          get_config: encode.struct({
            oracle: encode.address('CAZOKR2Y5E2OSWSIBRVZMJ47RUTQPIGVWSAQ2UISGAVC46XKPGDG5PKI'),
            status: encode.u32(1),
            bstop_rate: encode.u32(0),
          }),
          decimals: encode.u32(7),
          get_reserve_list: encode.vec(
            [
              XLM,
              'CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE',
              'CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI',
              'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU',
            ].map(encode.address),
          ),
        };
        const value = known[call.method];
        if (!value) throw new Error(`${call.method} is not in the recording`);
        return { ledger: blend.ledger.sequence, value };
      },
    };
    return nextPracticeStep(onBlend, 'blend', NOBODY);
  };

  test('is one contract on Blend, where a loan has no number', async () => {
    // Whoever has nothing starts like whoever has other coins there and owes less than a cent.
    for (const hasLoan of [false, true]) {
      const first = await nextOnBlend(hasLoan);
      if (first.step !== 'supply') throw new Error(first.step);
      expect(scValToNative(first.call.args?.[3] ?? encode.nothing)).toEqual([
        { address: XLM, amount: 400_0000000n, request_type: 2 },
      ]);
    }
  });
});

test('falls by taking out the collateral that is between two healths', async () => {
  const fall = await fallOf(network({ owes: true }), loan, NOBODY);
  // Its health was 1.1203, so this is 1.8% of its 12,700 XLM or so.
  expect(fall?.call.method).toBe('withdraw');
  expect(Number(fall?.units) / 1e7).toBeGreaterThan(225);
  expect(Number(fall?.units) / 1e7).toBeLessThan(235);
  expect(await fallOf(network({}), loan, NOBODY)).toBeNull();
});

test('gives back what the wallet holds, when there is something to give', async () => {
  const call = await settlementOf(network({ owes: true, trusts: true, xlm: 5n }), loan, NOBODY);
  expect(call?.method).toBe('repay');
  expect(scValToNative(call?.args?.[2] ?? encode.nothing)).toMatchObject([[{ hub_id: 1 }, 5n]]);
  expect(await settlementOf(network({ owes: true, trusts: true }), loan, NOBODY)).toBeNull();
  expect(await settlementOf(network({}), loan, NOBODY)).toBeNull();
});

describe('looking after a loan', () => {
  const terms = { loan, owner: NOBODY } as NetTerms;
  const POOL = pools.testnet[0];
  const pays = (units: bigint, during = false) => {
    const {
      contract,
      method,
      args = [],
    } = blendCall(POOL, NOBODY, [
      { type: 5, asset: USDC, units },
      ...(during ? [{ type: 9, asset: USDC, units: 0n }] : []),
    ]);
    const call = new xdr.InvokeContractArgs({
      contractAddress: new Address(contract).toScAddress(),
      functionName: method,
      args: [...args],
    });
    return unsigned(NOBODY, call, [transfer(USDC, NOBODY, units, POOL)]).toXdr('base64');
  };
  const [plain, called] = [pays(100n), pays(100n, true)];
  const receipt = { hash: 'abc', ledger: 1, value: null };
  const look = async (
    limit: string,
    rehearsal: Rehearsal = 'works',
    during: Rehearsal | null = null,
  ) => {
    let sent = 0;
    const seen = await lookAfter(
      {
        reads: network({ owes: true }),
        rehearse: (entry) => Promise.resolve(entry === plain ? rehearsal : (during ?? 'refused')),
        sendNet: () => {
          sent++;
          return Promise.resolve({ ...receipt, terms });
        },
      },
      { limit: parseWad(limit), entry: plain, ...(during && { auction: called }) },
      terms,
    );
    return { ...seen, sent };
  };

  test('waits above the limit and sends the net below it', async () => {
    // Its health was 1.1203.
    expect(await look('1.10')).toMatchObject({ state: 'waiting', sent: 0 });
    expect(await look('1.13')).toMatchObject({ state: 'sent', sent: 1, receipt });
    // At the limit it is not below it.
    expect([isDue(9n, 10n), isDue(10n, 10n), isDue(null, 10n)]).toEqual([true, false, false]);
  });

  test('sends nothing that would not work', async () => {
    expect(await look('1.13', 'short')).toMatchObject({ state: 'short', sent: 0 });
  });

  test('calls off a liquidation that has begun, whatever the limit was', async () => {
    const begun = await look('1.05', 'auction', 'works');
    expect(begun).toMatchObject({ state: 'sent', sent: 1, calledOff: true });
    expect(await look('1.05', 'auction', 'short')).toMatchObject({ state: 'short', sent: 0 });
    // One without the second half can only say so.
    expect(await look('1.05', 'auction')).toMatchObject({ state: 'auction', sent: 0 });
  });

  test('pays the largest amount that the wallet can', async () => {
    const [half, calledHalf] = [pays(50n), pays(50n, true)];
    const lookWith = (limit: string, states: Record<string, Rehearsal>) =>
      lookAfter(
        {
          reads: network({ owes: true }),
          rehearse: (entry) => Promise.resolve(states[entry] ?? 'refused'),
          sendNet: () => Promise.resolve({ ...receipt, terms }),
        },
        {
          limit: parseWad(limit),
          entry: plain,
          auction: called,
          smaller: [{ entry: half, auction: calledHalf }],
        },
        terms,
      );
    const poorer = { [plain]: 'short', [half]: 'works' } as const;
    expect(await lookWith('1.13', poorer)).toMatchObject({ state: 'sent', units: 50n });
    expect(await lookWith('1.10', poorer)).toMatchObject({ state: 'waiting', units: 50n });
    const richer = { [plain]: 'works', [half]: 'works' } as const;
    expect(await lookWith('1.13', richer)).toMatchObject({ state: 'sent', units: 100n });
    const begun = { [plain]: 'auction', [called]: 'short', [half]: 'auction' } as const;
    expect(await lookWith('1.05', { ...begun, [calledHalf]: 'works' })).toMatchObject({
      state: 'sent',
      units: 50n,
      calledOff: true,
    });
    expect(await lookWith('1.05', { ...begun, [calledHalf]: 'short' })).toMatchObject({
      state: 'short',
    });
    // Nothing else is a reason to pay less.
    expect(await lookWith('1.13', { [plain]: 'used', [half]: 'works' })).toMatchObject({
      state: 'used',
    });
  });

  test('has nothing to do once nothing is owed', async () => {
    expect(await readHealth(network({}), loan, NOBODY)).toBeNull();
  });
});
