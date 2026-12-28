import { describe, expect, test } from 'bun:test';
import { xdr } from '@stellar/stellar-sdk';
import {
  anyLedger,
  ContractError,
  decode,
  recorder,
  replay,
  snapshot,
  UnstableLedgerError,
  type Transport,
  type View,
} from '../src/index.ts';

const CONTRACT = 'CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q';
const call = { contract: CONTRACT, method: 'value' };

/** A network that answers each call with the ledger it is on, and moves to the next on demand. */
function network(moveAfterCall: (count: number) => boolean) {
  let sequence = 100;
  let count = 0;
  const transport: Transport = {
    latestLedger: () => Promise.resolve({ sequence, closedAt: sequence * 5 }),
    simulate: () => {
      const seen = { ledger: sequence, value: xdr.ScVal.scvU32(sequence) };
      count += 1;
      if (moveAfterCall(count)) sequence += 1;
      return Promise.resolve(seen);
    },
  };
  return transport;
}

test('what agrees with nothing else can come from any ledger', async () => {
  const view = anyLedger(network(() => true));
  expect([await view(call, decode.u32), await view(call, decode.u32)]).toEqual([100, 101]);
});

describe('snapshot', () => {
  test('tells the calls of an attempt that failed not to go out', async () => {
    const signals: (AbortSignal | undefined)[] = [];
    const moving = network((count) => count === 1);
    const transport: Transport = {
      ...moving,
      simulate: (asked, signal) => {
        signals.push(signal);
        return moving.simulate(asked);
      },
    };
    const both = (view: View) =>
      Promise.all([view(call, decode.u32), view(call, decode.u32).then((value) => value)]);
    await snapshot(transport, both);
    expect(signals.map((signal) => signal?.aborted)).toEqual([true, true, true, true]);
    expect(signals[0]).not.toBe(signals[2]);
  });

  test('starts over when a ledger closes midway', async () => {
    const transport = network((count) => count === 1);
    const { ledger, value } = await snapshot(transport, async (view) => [
      await view(call, decode.u32),
      await view(call, decode.u32),
    ]);
    expect(ledger).toEqual({ sequence: 101, closedAt: 505 });
    expect(value).toEqual([101, 101]);
  });

  test('gives up when no ledger lasts long enough', async () => {
    const transport = network(() => true);
    const read = snapshot(
      transport,
      async (view) => {
        await view(call, decode.u32);
        await view(call, decode.u32);
      },
      { attempts: 3 },
    );
    expect(await read.catch((error: unknown) => error)).toBeInstanceOf(UnstableLedgerError);
  });

  test('ignores a refusal that belongs to a later ledger', async () => {
    let refusals = 0;
    const steady = network(() => false);
    const read = snapshot(
      {
        ...steady,
        simulate: (request) => {
          refusals += 1;
          return refusals === 1
            ? Promise.reject(new ContractError(request, 101, 7, 'refused'))
            : steady.simulate(request);
        },
      },
      (view) => view(call, decode.u32),
    );
    expect((await read).value).toBe(100);
  });

  test('repeats a call that reached a server one ledger behind', async () => {
    const steady = network(() => false);
    const behind = [
      () => Promise.resolve({ ledger: 99, value: xdr.ScVal.scvU32(99) }),
      () => Promise.reject(new ContractError(call, 99, 7, 'refused')),
    ];
    let reads = 0;
    const { ledger, value } = await snapshot(
      { ...steady, simulate: (request) => behind.shift()?.() ?? steady.simulate(request) },
      (view) => {
        reads += 1;
        return view(call, decode.u32);
      },
      { catchUp: 0 },
    );
    expect([ledger.sequence, value]).toEqual([100, 100]);
    expect(reads).toBe(1);
  });

  test('lets a real failure through at once', async () => {
    let reads = 0;
    const read = snapshot(
      network(() => false),
      () => {
        reads += 1;
        return Promise.reject(new Error('boom'));
      },
    );
    expect(await read.catch((error: unknown) => error)).toEqual(new Error('boom'));
    expect(reads).toBe(1);
  });
});

describe('recording', () => {
  test('replays a read exactly, without the abandoned attempt', async () => {
    const recorded = recorder(network((count) => count === 1));
    const read = (transport: Transport) =>
      snapshot(transport, async (view) => [
        await view(call, decode.u32),
        await view({ ...call, args: [xdr.ScVal.scvU32(1)] }, decode.u32),
      ]);

    const original = await read(recorded);
    const recording = recorded.recording();
    expect(Object.keys(recording.calls)).toHaveLength(2);

    const throughJson = JSON.parse(JSON.stringify(recording)) as typeof recording;
    expect(await read(replay(throughJson))).toEqual(original);
  });

  test('drops an answer that arrives after its attempt was abandoned', async () => {
    const ledgers = [100, 101];
    const answer = Promise.withResolvers<{ ledger: number; value: xdr.ScVal }>();
    const recorded = recorder({
      latestLedger: () => Promise.resolve({ sequence: ledgers.shift() ?? 0, closedAt: 0 }),
      simulate: () => answer.promise,
    });
    await recorded.latestLedger();
    const late = recorded.simulate(call);
    await recorded.latestLedger();
    answer.resolve({ ledger: 100, value: xdr.ScVal.scvU32(1) });
    await late;
    expect(recorded.recording()).toEqual({ ledger: { sequence: 101, closedAt: 0 }, calls: {} });
  });

  test('replays a refusal with its error number', async () => {
    const recorded = recorder({
      latestLedger: () => Promise.resolve({ sequence: 100, closedAt: 500 }),
      simulate: (request) => Promise.reject(new ContractError(request, 100, 1205, 'refused')),
    });
    await recorded.latestLedger();
    await recorded.simulate(call).catch(() => null);
    const error = await replay(recorded.recording())
      .simulate(call)
      .catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ContractError);
    expect(error).toMatchObject({ code: 1205, ledger: 100 });
  });

  test('refuses a call it never saw', async () => {
    const empty = replay({ ledger: { sequence: 1, closedAt: 5 }, calls: {} });
    const read = snapshot(empty, (view) => view(call, decode.u32));
    expect(await read.catch(String)).toContain('not in the recording: value');
  });

  test('has nothing before a read', () => {
    expect(() => recorder(network(() => false)).recording()).toThrow('nothing has been recorded');
  });
});
