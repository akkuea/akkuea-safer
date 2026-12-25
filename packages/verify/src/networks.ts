import { pools } from '@akkuea/safer-blend';
import { controllers } from '@akkuea/safer-xoxno';
import { Networks } from '@stellar/stellar-sdk';

export interface Network {
  readonly passphrase: string;
  /** A public server that needs no account. */
  readonly rpcUrl: string;
  /** Requests per second. Below what the server allows, because others use it too. */
  readonly perSecond: number;
  readonly controller: string;
  readonly pools: readonly string[];
  /** The two price sources that XOXNO averages. */
  readonly oracles?: { readonly reflector: string; readonly redstone: string };
}

export const networks: Record<'testnet' | 'mainnet', Network> = {
  testnet: {
    passphrase: Networks.TESTNET,
    rpcUrl: 'https://soroban-testnet.stellar.org',
    perSecond: 10,
    controller: controllers.testnet,
    pools: pools.testnet,
  },
  mainnet: {
    passphrase: Networks.PUBLIC,
    // OnFinality states a limit of 5 per second for its public server.
    rpcUrl: 'https://stellar.api.onfinality.io/public',
    perSecond: 4,
    controller: controllers.mainnet,
    pools: pools.mainnet,
    // From configs/networks.json in XOXNO/rs-lending-xlm.
    oracles: {
      reflector: 'CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN',
      redstone: 'CA526Y2NQWGWVVQ7RFFPGAZMU66PSYJ3UC2MTVAV4ZU7OM5BOPHDXUSG',
    },
  },
};
