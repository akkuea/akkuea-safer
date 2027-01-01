import { describe, expect, test } from 'bun:test';
import { createPosition, healthFactor, mulDiv, parseWad, WAD } from '@akkuea/safer-core';
import { ActError } from '../src/client/api.ts';
import { isGoing, runDemo, withNet, type Demo, type Hands } from '../src/client/demo.ts';
import { exampleLookup } from '../src/client/example.ts';
import type { Asker } from '../src/client/testnet.ts';
import type { Signer } from '../src/client/wallet.ts';
import type { Lookup, ValuedLoan } from '../src/shared/loans.ts';
import type { Ask } from '../src/shared/testnet.ts';
import { nets } from './practice.ts';

const HASH = 'a'.repeat(64);
const toSign = { xdr: 'AAAA', payload: 'AAAA' };
const signer: Signer = {
  kind: 'practice',
  address: 'GABC',
  transaction: ({ xdr }) => Promise.resolve({ xdr, signature: 'signed' }),
  authorization: () => Promise.resolve('signed'),
};

/** A loan at this health, called as the protocol calls it. */
function loanAt(id: string, health: string): ValuedLoan {
  const [loan] = exampleLookup(1_800_000_000).loans;
  if (loan?.status !== 'valued') throw new Error('the example has a loan');
  const { collateral, debt } = loan.position;
  const now = healthFactor(loan.position) ?? WAD;
  const scale = (amount: bigint) => mulDiv(amount, now, parseWad(health), 'up');
  const less = debt.map((leg) => ({
    ...leg,
    amount: scale(leg.amount),
    value: scale(leg.value),
    weighted: scale(leg.weighted),
  }));
  return { ...loan, id, position: createPosition({ collateral, debt: less }) };
}

/** Testnet for one rescue. `twist` answers what a test wants to be different. */
function world(twist: (ask: Ask, times: number) => object | undefined = () => undefined) {
  const asked: Ask[] = [];
  let health = '1.30';
  let id = '';
  const ask = ((what: Ask) => {
    asked.push(what);
    const times = asked.filter(({ do: name }) => name === what.do).length;
    const other = twist(what, times);
    if (other instanceof Error) return Promise.reject(other);
    if (other) return Promise.resolve(other);
    switch (what.do) {
      case 'practice':
        id = what.protocol === 'xoxno' ? 'xoxno-127' : 'blend-C';
        if (times === 1) return Promise.resolve({ step: 'fund' });
        return Promise.resolve({ step: 'done', loan: id });
      case 'net':
        return Promise.resolve([{ ...toSign, entry: 'AAAA', expires: 1 }]);
      case 'seal':
        return Promise.resolve({ net: 'waiting' });
      case 'misuse':
        return Promise.resolve([
          { what: 'as signed', said: null },
          { what: 'steal', said: 'no' },
        ]);
      case 'look':
        return Promise.resolve(nets.sent);
      case 'send':
        return Promise.resolve({ hash: HASH });
      default:
        return Promise.resolve(toSign);
    }
  }) as unknown as Asker;
  let clock = 0;
  const hands: Hands = {
    ask,
    read: () =>
      Promise.resolve({ network: 'testnet', leftOut: 0, loans: [loanAt(id, health)] } as Lookup),
    pause: () => Promise.resolve(),
    now: () => (clock += 20_000),
  };
  return { asked, hands, become: (now: string) => (health = now) };
}
const run = async (hands: Hands, protocol: 'xoxno' | 'blend' = 'xoxno') => {
  const told: Demo[] = [];
  const demo = await runDemo(signer, protocol, (now) => told.push(now), hands);
  return { demo, told };
};

describe('a rescue with one press', () => {
  test('goes from nothing to a loan that was saved and paid back', async () => {
    const { asked, hands } = world();
    const { demo, told } = await run(hands);
    expect(told.map(({ at }) => at)).toEqual([
      ...['open', 'sign', 'steal', 'fall', 'rescue', 'return'],
      null,
    ] as (typeof told)[number]['at'][]);
    expect(demo.opened).toEqual([{ step: 'fund' }]);
    expect(demo).toMatchObject({
      protocol: 'xoxno',
      moved: false,
      fell: HASH,
      settled: HASH,
      seconds: 20,
      net: { net: 'waiting', owner: 'GABC', loan: 'xoxno-127', asset: 'USDC', hash: HASH },
    });
    expect(demo.problem).toBeUndefined();
    expect(told.map(isGoing)).toEqual([true, true, true, true, true, true, false]);
    expect(isGoing(null)).toBe(false);
    const names = asked.map(({ do: name }) => name);
    expect(names).toEqual([
      ...[
        'practice',
        'practice',
        'net',
        'seal',
        'misuse',
        'fall',
        'send',
        'look',
        'settle',
        'send',
      ],
    ] as typeof names);
  });

  test('goes to the other market when one has nothing left to lend', async () => {
    const full = world((ask) =>
      ask.do === 'practice' && ask.protocol === 'xoxno'
        ? new ActError('refused', 'Error(Contract, #312)')
        : undefined,
    );
    expect((await run(full.hands)).demo).toMatchObject({
      protocol: 'blend',
      moved: true,
      at: null,
    });
    const both = world((ask) =>
      ask.do === 'practice' ? new ActError('refused', 'no') : undefined,
    );
    expect((await run(both.hands, 'blend')).demo).toMatchObject({
      protocol: 'xoxno',
      at: 'open',
      problem: { why: 'refused', said: 'no' },
    });
  });

  test('does not go anywhere else when it only lost the network', async () => {
    const { hands } = world((ask) =>
      ask.do === 'practice' ? new ActError('unreachable') : undefined,
    );
    expect((await run(hands)).demo).toMatchObject({
      moved: false,
      problem: { why: 'unreachable' },
    });
  });

  test('starts over with a loan that somebody left too low', async () => {
    const low = world((ask, times) => {
      if (ask.do === 'settle' && times === 1) low.become('1.30');
      return undefined;
    });
    low.become('1.12');
    const { demo } = await run(low.hands);
    expect(demo.at).toBeNull();
    expect(low.asked.filter(({ do: name }) => name === 'practice')).toHaveLength(3);
    expect(low.asked.filter(({ do: name }) => name === 'settle')).toHaveLength(2);
  });

  test.each(['1.49', '2.50'])(
    'starts over with a copy of a loan whose health is %s',
    async (left) => {
      const copy = world((ask, times) => {
        if (ask.do === 'settle' && times === 1) copy.become('1.30');
        return undefined;
      });
      copy.become(left);
      const { demo } = await run(copy.hands);
      const usual = await run(world().hands);
      expect(demo.at).toBeNull();
      expect(demo.net?.amount).toBe(usual.demo.net?.amount);
      expect(copy.asked.filter(({ do: name }) => name === 'settle')).toHaveLength(2);
    },
  );

  test('looks until the payment is there, and says so when it never comes', async () => {
    const late = world((ask, times) => (ask.do === 'look' && times < 4 ? nets.waiting : undefined));
    expect((await run(late.hands)).demo.at).toBeNull();
    const never = world((ask) => (ask.do === 'look' ? nets.waiting : undefined));
    const { demo } = await run(never.hands);
    expect(demo).toMatchObject({ at: 'rescue', problem: { why: 'refused', said: 'waiting' } });
    expect(never.asked.filter(({ do: name }) => name === 'look')).toHaveLength(12);
  });

  test('stops when the loan is not where it should be, or owes nothing', async () => {
    const { hands } = world();
    const nobody = { network: 'testnet', loans: [], leftOut: 0 } as const;
    const lost = await run({ ...hands, read: () => Promise.resolve(nobody) });
    expect(lost.demo).toMatchObject({ at: 'open', problem: { why: 'unreachable' } });
  });
});

test('a net is kept once, with the latest news about it', () => {
  const net = { net: 'a', owner: 'G', loan: 'l', limit: 1n, amount: 1n, asset: 'USDC' };
  const other = { ...net, net: 'b' };
  expect(withNet([other], net)).toEqual([net, other]);
  expect(withNet([other, net], { ...net, fell: 'f' })).toEqual([other, { ...net, fell: 'f' }]);
});
