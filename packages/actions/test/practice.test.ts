import { describe, expect, test } from 'bun:test';
import { parseWad } from '@akkuea/safer-core';
import {
  ContractError,
  encode,
  replay,
  type ContractCall,
  type Transport,
} from '@akkuea/safer-soroban';
import { positionTokens } from '@akkuea/safer-xoxno';
import { scValToNative, xdr } from '@stellar/stellar-sdk';
import { lookAfter, nextPracticeStep, readHealth, type NetTerms } from '../src/index.ts';
import blend from '../../verify/test/fixtures/blend-testnet.json';
import recording from '../../xoxno/test/fixtures/xoxno-127.json';

const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const loan = { protocol: 'xoxno', account: '127' } as const;
const [positions = '', health = '', markets = ''] = Object.values(recording.calls);
const parse = (text: string) => xdr.ScVal.fromXdr(text, 'base64');
const items = (value: xdr.ScVal) => (value.type === 'scvVec' ? [...(value.vec ?? [])] : []);

/** XOXNO on testnet, as far as somebody has got with a practice loan. */
function network(progress: { xlm?: bigint; trusts?: boolean; supplied?: boolean; owes?: boolean }) {
  const { xlm = 0n, trusts = false, supplied = false, owes = false } = progress;
  const [collateral, debt] = items(parse(positions));
  const answer = (call: ContractCall): xdr.ScVal => {
    const { contract, method, args = [] } = call;
    if (contract === positionTokens.testnet) {
      return encode.u32(method === 'balance' ? (supplied ? 1 : 0) : 127);
    }
    switch (method) {
      case 'balance':
        if (contract !== XLM && !trusts) throw new ContractError(call, 1, 13, 'no trustline');
        return encode.i128(xlm);
      case 'get_account_positions':
        return encode.vec([
          collateral ?? encode.nothing,
          (owes ? debt : undefined) ?? xdr.ScVal.scvMap([]),
        ]);
      case 'get_market_indexes_detailed': {
        // One state for each market asked for: XLM comes first in the recording.
        const asked = items(args[0] ?? encode.nothing).length;
        return encode.vec(items(parse(markets)).slice(0, asked));
      }
      default:
        return parse(health);
    }
  };
  const transport: Transport = {
    latestLedger: () => Promise.resolve(recording.ledger),
    // eslint-disable-next-line @typescript-eslint/require-await -- so that a throw rejects
    simulate: async (call) => ({ ledger: recording.ledger.sequence, value: answer(call) }),
  };
  return transport;
}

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

  test('borrows enough to be interesting, and no more', async () => {
    const step = await next({ xlm: 1n, trusts: true, supplied: true });
    if (step.step !== 'borrow') throw new Error(step.step);
    const amounts = scValToNative(step.call.args?.[2] ?? encode.nothing) as [unknown, bigint][];
    // What counts of the collateral is worth 1,125.61 dollars, and health is to be 1.15.
    expect(amounts[0]?.[1]).toBeGreaterThan(978_0000000n);
    expect(amounts[0]?.[1]).toBeLessThan(979_0000000n);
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
    expect(await nextOnBlend(true)).toMatchObject({ step: 'done', loan: { protocol: 'blend' } });
    const first = await nextOnBlend(false);
    if (first.step !== 'supply') throw new Error(first.step);
    expect(scValToNative(first.call.args?.[3] ?? encode.nothing)).toEqual([
      { address: XLM, amount: 5_000_0000000n, request_type: 2 },
    ]);
  });
});

describe('looking after a loan', () => {
  const terms = { loan, owner: NOBODY } as NetTerms;
  const receipt = { hash: 'abc', ledger: 1, value: null };
  const look = async (limit: string, rehearsal: 'works' | 'short' = 'works') => {
    let sent = 0;
    const seen = await lookAfter(
      {
        reads: network({ owes: true }),
        rehearse: () => Promise.resolve(rehearsal),
        sendNet: () => {
          sent++;
          return Promise.resolve({ ...receipt, terms });
        },
      },
      { limit: parseWad(limit), entry: '' },
      terms,
    );
    return { ...seen, sent };
  };

  test('waits above the limit and sends the net below it', async () => {
    // Its health was 1.1203.
    expect(await look('1.10')).toMatchObject({ state: 'waiting', sent: 0 });
    expect(await look('1.13')).toMatchObject({ state: 'sent', sent: 1, receipt });
  });

  test('sends nothing that would not work', async () => {
    expect(await look('1.13', 'short')).toMatchObject({ state: 'short', sent: 0 });
  });

  test('has nothing to do once nothing is owed', async () => {
    expect(await readHealth(network({}), loan, NOBODY)).toBeNull();
  });
});
