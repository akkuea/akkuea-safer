import { connect, networks } from '@akkuea/safer-soroban';
import { createApp, type Asset } from './app.ts';
import type { Config } from './config.ts';
import { createReader } from './reader.ts';

/** The app on a real network, for whoever runs it: this computer or a host. */
export function createService(
  { network, readsAtOnce, servers }: Config,
  assets: ReadonlyMap<string, Asset>,
): (request: Request) => Promise<Response> {
  // The message of an error can hold an address, and nobody should find those in a log.
  const log = (text: string, error: unknown) => {
    const name = error instanceof Error ? error.name : 'error';
    console.error(`${new Date().toISOString()} ${text}${name}`);
  };
  const transport = connect(
    { ...networks[network], servers },
    {
      onFailure: (server, error) => {
        log(`${server} failed: `, error);
      },
    },
  );
  return createApp({
    read: createReader(transport, network, { atOnce: readsAtOnce }),
    assets,
    onError: (error) => {
      log('', error);
    },
  });
}
