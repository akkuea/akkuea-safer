import { networks, rpcTransport } from '@akkuea/safer-soroban';
import { createApp, type Asset } from './app.ts';
import type { Config } from './config.ts';
import { createReader } from './reader.ts';

/** The app on a real network, for whoever runs it: this computer or a host. */
export function createService(
  { network, readsAtOnce, rpc }: Config,
  assets: ReadonlyMap<string, Asset>,
): (request: Request) => Promise<Response> {
  const transport = rpcTransport({ networkPassphrase: networks[network].passphrase, ...rpc });
  return createApp({
    read: createReader(transport, network, { atOnce: readsAtOnce }),
    assets,
    onError: (error) => {
      // The message of an error can hold an address, and nobody should find those in a log.
      console.error(`${new Date().toISOString()} ${error instanceof Error ? error.name : 'error'}`);
    },
  });
}
