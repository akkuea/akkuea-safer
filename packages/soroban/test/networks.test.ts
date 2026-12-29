import { afterEach, expect, test } from 'bun:test';
import { Networks } from '@stellar/stellar-sdk';
import { connect, networks, type Server } from '../src/index.ts';

const running: ReturnType<typeof Bun.serve>[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((server) => server.stop(true)));
});

/** A local stand-in for a public server, so the connection and its failures are real ones. */
function stand(name: string, answer: () => Response | Promise<Response>) {
  const asked = { times: 0 };
  const server = Bun.serve({
    port: 0,
    fetch: () => {
      asked.times++;
      return answer();
    },
  });
  running.push(server);
  return { name, url: server.url.href, limits: {}, asked };
}
const works = (sequence: number) => () =>
  Response.json({
    jsonrpc: '2.0',
    id: 1,
    result: {
      status: 'NOT_FOUND',
      latestLedger: sequence,
      latestLedgerCloseTime: String(Math.floor(Date.now() / 1000)),
    },
  });

const open = (servers: readonly [Server, ...Server[]], failed: string[] = []) =>
  connect(
    { passphrase: Networks.TESTNET, servers },
    {
      allowHttp: true,
      patience: 60,
      pause: 0,
      onFailure: (server) => failed.push(server),
    },
  );

test.each([
  ['refuses, because it is too busy', () => new Response('slow down', { status: 429 })],
  ['is down', () => new Response('<html>', { status: 502 })],
  ['is not there any more', () => new Response('chain not found', { status: 404 })],
  ['says nothing', () => Bun.sleep(500).then(works(1))],
  ['answers something else', () => new Response('hello')],
])('asks the next server when the first one %s', async (_, answer) => {
  const failed: string[] = [];
  const first = stand('First', answer);
  const transport = open([first, stand('Second', works(7))], failed);
  expect((await transport.latestLedger()).sequence).toBe(7);
  expect((await transport.latestLedger()).sequence).toBe(7);
  expect(first.asked.times).toBe(1);
  expect(failed).toEqual(['First']);
});

test('insists with a server that has nobody to take over', async () => {
  let refusals = 1;
  const busy = () => (refusals-- > 0 ? new Response('', { status: 429 }) : works(3)());
  const only = stand('Only', busy);
  expect((await open([only]).latestLedger()).sequence).toBe(3);
  expect(only.asked.times).toBe(2);
});

test('has servers of different owners behind the first one on mainnet', () => {
  const hosts = networks.mainnet.servers.map(({ url }) =>
    new URL(url).hostname.split('.').slice(-2).join('.'),
  );
  expect(hosts.length).toBeGreaterThanOrEqual(3);
  expect(new Set(hosts).size).toBe(hosts.length);
});
