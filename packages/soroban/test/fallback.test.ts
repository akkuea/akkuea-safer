import { afterEach, describe, expect, setSystemTime, test } from 'bun:test';
import { xdr } from '@stellar/stellar-sdk';
import {
  ContractError,
  decode,
  requestQueue,
  RpcError,
  snapshot,
  withFallback,
  type ContractCall,
  type Transport,
} from '../src/index.ts';

const CONTRACT = 'CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q';
const call = (method: string): ContractCall => ({ contract: CONTRACT, method });
const down = new RpcError('out of reach');

interface State {
  sequence: number;
  readonly asked: string[];
  /** What it fails with, once it has been asked more than `after` times. */
  fails: Error | null;
  after: number;
}

/** A server at one ledger, whose every value is that ledger's number. */
function server(sequence: number, { age = 1 }: { age?: number } = {}) {
  const state: State = { sequence, asked: [], fails: null, after: Infinity };
  const answer = <T>(name: string, value: T): Promise<T> => {
    state.asked.push(name);
    const { fails, asked, after } = state;
    return fails && asked.length > after ? Promise.reject(fails) : Promise.resolve(value);
  };
  const transport: Transport = {
    latestLedger: () =>
      answer('ledger', {
        sequence: state.sequence,
        closedAt: Math.floor(Date.now() / 1000) - age,
      }),
    simulate: ({ method }) =>
      answer(method, { ledger: state.sequence, value: xdr.ScVal.scvU32(state.sequence) }),
  };
  return Object.assign(state, { transport });
}
/** Works until it has answered this many calls. */
function dying(sequence: number, after: number, fails: Error = down) {
  const one = server(sequence);
  Object.assign(one, { fails, after });
  return one;
}

const quick = { pause: 0 };
const both = (...servers: { transport: Transport }[]) =>
  withFallback(
    servers.map(({ transport }) => transport),
    quick,
  );

afterEach(() => {
  setSystemTime();
});

test('asks only the first one while it answers', async () => {
  const [first, second] = [server(5), server(5)];
  const transport = both(first, second);
  await transport.latestLedger();
  await transport.simulate(call('a'));
  expect([first.asked, second.asked]).toEqual([['ledger', 'a'], []]);
});

test('asks the next one when the first fails, and leaves the first alone for a while', async () => {
  const [first, second] = [dying(5, 0), server(5)];
  const failed: number[] = [];
  const transport = withFallback([first.transport, second.transport], {
    ...quick,
    onFailure: (index) => failed.push(index),
  });
  await transport.simulate(call('a'));
  await transport.simulate(call('b'));
  expect([first.asked, second.asked]).toEqual([['a'], ['a', 'b']]);

  setSystemTime(Date.now() + 10_001);
  await transport.simulate(call('c'));
  expect(first.asked).toEqual(['a', 'c']);
  // It failed twice in a row, so it now rests twice as long.
  setSystemTime(Date.now() + 10_001);
  await transport.simulate(call('d'));
  expect(first.asked).toEqual(['a', 'c']);

  first.fails = null;
  setSystemTime(Date.now() + 10_001);
  await transport.simulate(call('e'));
  await transport.simulate(call('f'));
  expect(first.asked).toEqual(['a', 'c', 'e', 'f']);
  expect(failed).toEqual([0, 0]);
});

describe('when the first one fails halfway through a read', () => {
  const read = (transport: Transport) =>
    snapshot(
      transport,
      async (view) => {
        const values = [];
        for (const method of ['a', 'b', 'c', 'd'])
          values.push(await view(call(method), decode.u32));
        return values;
      },
      { catchUp: 0 },
    );

  test('goes on with another one that is at the same ledger', async () => {
    const [first, second] = [dying(5, 3), server(5)];
    const { ledger, value } = await read(both(first, second));
    expect([ledger.sequence, value]).toEqual([5, [5, 5, 5, 5]]);
    expect(first.asked).toEqual(['ledger', 'a', 'b', 'c']);
    expect(second.asked).toEqual(['c', 'd']);
  });

  test('starts over when the other one is ahead, and mixes nothing', async () => {
    const [first, second] = [dying(5, 3), server(6)];
    const { ledger, value } = await read(both(first, second));
    expect([ledger.sequence, value]).toEqual([6, [6, 6, 6, 6]]);
  });

  test('waits for the other one when it is behind', async () => {
    const [first, second] = [dying(5, 3), server(4)];
    const catchingUp: Transport = {
      latestLedger: () => second.transport.latestLedger(),
      simulate: (asked) => {
        if (second.asked.length === 2) second.sequence = 5;
        return second.transport.simulate(asked);
      },
    };
    const { value } = await read(both(first, { transport: catchingUp }));
    expect(value).toEqual([5, 5, 5, 5]);
    expect(second.asked).toEqual(['c', 'c', 'c', 'd']);
  });
});

test('takes the refusal of a contract as an answer', async () => {
  const refusal = new ContractError(call('a'), 5, 7, 'refused');
  const [first, second] = [dying(5, 0, refusal), server(5)];
  expect(await both(first, second).simulate(call('a')).catch(String)).toContain('refused');
  expect(second.asked).toEqual([]);
});

test('does not believe a server that stopped following the network', async () => {
  const [first, second] = [server(3, { age: 3600 }), server(9)];
  expect((await both(first, second).latestLedger()).sequence).toBe(9);
  expect(await both(first).latestLedger().catch(String)).toMatch(/ledger is 360\d s old/);
});

test('sends the calls that wait for a server elsewhere as soon as it fails', async () => {
  const inTurn = requestQueue({ atOnce: 1, attempts: 1 });
  let asked = 0;
  const slow: Transport = {
    latestLedger: () => Promise.reject(down),
    simulate: (_, signal) =>
      inTurn(async () => {
        asked++;
        await Bun.sleep(5);
        throw down;
      }, signal),
  };
  const second = server(5);
  const transport = both({ transport: slow }, second);
  await Promise.all(['a', 'b', 'c', 'd'].map((method) => transport.simulate(call(method))));
  expect(asked).toBe(1);
  expect(second.asked.sort()).toEqual(['a', 'b', 'c', 'd']);
});

test('goes round all of them before it gives up', async () => {
  const [first, second] = [dying(5, 0), dying(5, 0)];
  expect(await both(first, second).simulate(call('a')).catch(String)).toContain('out of reach');
  expect([first.asked.length, second.asked.length]).toEqual([3, 3]);

  const [third, fourth] = [dying(5, 0), dying(5, 0)];
  const transport = both(third, fourth);
  const later = transport.simulate(call('a'));
  await Bun.sleep(0);
  fourth.fails = null;
  expect((await later).ledger).toBe(5);
});

test('stops when nobody waits for the answer any more, and blames no server', async () => {
  const [first, second] = [server(5), server(5)];
  const stop = new AbortController();
  first.transport.simulate = (_, signal) => {
    stop.abort();
    signal?.throwIfAborted();
    throw new Error('not aborted');
  };
  const transport = both(first, second);
  const error = await transport.simulate(call('a'), stop.signal).catch((e: unknown) => e);
  expect((error as Error).name).toBe('AbortError');
  expect(second.asked).toEqual([]);
});
