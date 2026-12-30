import { createTestnet } from '@akkuea/safer-actions';
import { connect, networks } from '@akkuea/safer-soroban';
import { createApp, type Asset } from './app.ts';
import type { Config } from './config.ts';
import { createChecker, createRehearser } from './check.ts';
import { createDesk } from './desk.ts';
import { createReader } from '@akkuea/safer';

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
  const testnet = createTestnet();
  const both = {
    testnet: testnet.reads,
    mainnet: network === 'mainnet' ? transport : connect(networks.mainnet),
  };
  return createApp({
    read: createReader(transport, network, { atOnce: readsAtOnce }),
    check: createChecker(both),
    rehearse: createRehearser(both),
    testnet: { read: createReader(testnet.reads, 'testnet'), act: createDesk(testnet) },
    assets,
    onError: (error) => {
      log('', error);
    },
  });
}
