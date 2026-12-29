import { expect, test } from 'bun:test';
import { RpcError, withFallback, type Transport } from '@akkuea/safer-soroban';
import { createReader } from '../src/server/reader.ts';
import { NOBODY, recordedNetwork } from './network.ts';

const everything = { kind: 'address', address: NOBODY } as const;

/** A server that goes away after this many calls. */
function cutAfter(calls: number): Transport & { asked: number } {
  const network = recordedNetwork();
  const cut = {
    asked: 0,
    latestLedger: () => answer(() => network.latestLedger()),
    simulate: (call: Parameters<Transport['simulate']>[0]) => answer(() => network.simulate(call)),
  };
  const answer = <T>(ask: () => Promise<T>): Promise<T> =>
    ++cut.asked > calls ? Promise.reject(new RpcError('out of reach')) : ask();
  return cut;
}

/** The recordings are from days ago. */
const patient = { oldest: Infinity, pause: 0 };

test('finds the same loans wherever in the read the first server goes away', async () => {
  const whole = recordedNetwork();
  const expected = await createReader(whole, 'mainnet')(everything);
  expect(expected.loans).toHaveLength(2);
  expect(whole.calls.length).toBeGreaterThan(20);
  for (let calls = 0; calls <= whole.calls.length; calls++) {
    const first = cutAfter(calls);
    const transport = withFallback([first, recordedNetwork()], patient);
    expect(await createReader(transport, 'mainnet')(everything)).toEqual(expected);
    expect(first.asked).toBeGreaterThanOrEqual(calls);
  }
});

test('says that it could not read when every server is gone', async () => {
  const transport = withFallback([cutAfter(5), cutAfter(9)], patient);
  const failure = await createReader(transport, 'mainnet')(everything).catch(String);
  expect(failure).toContain('out of reach');
});
