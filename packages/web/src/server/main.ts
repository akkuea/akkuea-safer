import { networks, rpcTransport } from '@akkuea/safer-soroban';
import { createApp } from './app.ts';
import { buildAssets } from './assets.ts';
import { readConfig } from './config.ts';
import { createReader } from './reader.ts';

const { network, port, hostname, readsAtOnce, rpc } = readConfig(process.env);

const transport = rpcTransport({ networkPassphrase: networks[network].passphrase, ...rpc });
const server = Bun.serve({
  port,
  hostname,
  // Longer than the app waits for the network.
  idleTimeout: 60,
  // A question is an address or a number.
  maxRequestBodySize: 1024,
  fetch: createApp({
    read: createReader(transport, network, { atOnce: readsAtOnce }),
    assets: await buildAssets(),
    onError: (error) => {
      // The message of an error can hold an address, and nobody should find those in a log.
      console.error(`${new Date().toISOString()} ${error instanceof Error ? error.name : 'error'}`);
    },
  }),
});
console.log(`Safer reads ${network}. Open ${server.url.href}`);
