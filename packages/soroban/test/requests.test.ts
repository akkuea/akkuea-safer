import { expect, test } from 'bun:test';
import { requestQueue, RpcError } from '../src/requests.ts';

const busy = { code: -32004, message: 'preflight queue full; retry later' };

/** Fails with each error in turn, then succeeds. */
const failing = (...errors: unknown[]) => {
  let calls = 0;
  return {
    request: () => {
      const error = errors[calls++];
      // The SDK rejects with the server's plain JSON too.
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      return error === undefined ? Promise.resolve('done') : Promise.reject(error);
    },
    calls: () => calls,
  };
};

test('asks again while the server is busy or out of reach', async () => {
  const { request, calls } = failing(
    busy,
    { response: { status: 429 } },
    { response: { status: 502 } },
    { isAxiosError: true },
  );
  const refused: boolean[] = [];
  const send = requestQueue({ firstWait: 0, onTry: (_, busy) => refused.push(busy) });
  expect(await send(request)).toBe('done');
  expect(calls()).toBe(5);
  expect(refused).toEqual([true, true, true, true, false]);
});

test('gives up in the end, with a readable error', async () => {
  const { request, calls } = failing(busy, busy, busy);
  const error = await requestQueue({ firstWait: 0, attempts: 2 })(request).catch(
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(RpcError);
  expect(String(error)).toContain('preflight queue full');
  expect(calls()).toBe(2);
});

test('does not repeat a request that failed for another reason', async () => {
  const { request, calls } = failing(new Error('no such host'));
  expect(await requestQueue()(request).catch(String)).toBe('Error: no such host');
  expect(calls()).toBe(1);
});

test('drops a request that nobody waits for any more', async () => {
  const send = requestQueue({ atOnce: 1 });
  const stop = new AbortController();
  const { request, calls } = failing();
  const first = send(() => Bun.sleep(1));
  const second = send(request, stop.signal).catch((error: unknown) => (error as Error).name);
  stop.abort();
  await first;
  expect(await second).toBe('AbortError');
  expect(calls()).toBe(0);
  expect(await send(request)).toBe('done');
});

test('keeps to its limit of requests at once, and serves everyone', async () => {
  const send = requestQueue({ atOnce: 2 });
  let running = 0;
  let most = 0;
  const answers = await Promise.all(
    [1, 2, 3, 4, 5].map((id) =>
      send(async () => {
        most = Math.max(most, ++running);
        await Bun.sleep(1);
        running--;
        return id;
      }),
    ),
  );
  expect(answers).toEqual([1, 2, 3, 4, 5]);
  expect(most).toBe(2);
});

test('starts no more requests per second than it is told', async () => {
  const send = requestQueue({ perSecond: 100 });
  const begin = performance.now();
  await Promise.all([1, 2, 3, 4, 5, 6].map(() => send(() => Promise.resolve())));
  // Five gaps of 10 ms. Timers may fire a little early.
  expect(performance.now() - begin).toBeGreaterThan(45);
});
