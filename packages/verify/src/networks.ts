import { pools } from '@akkuea/safer-blend';
import type { RequestLimits } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';
import { Networks } from '@stellar/stellar-sdk';

export interface Network {
  readonly passphrase: string;
  /** A public server that needs no account. */
  readonly rpcUrl: string;
  /** Below what the server allows, because others use it too. */
  readonly limits: RequestLimits;
  readonly controller: string;
  readonly pools: readonly string[];
  /** Blend's insurance contract, which lists the pools that it rewards. */
  readonly backstop?: string;
  /** The two price sources that XOXNO averages. */
  readonly oracles?: { readonly reflector: string; readonly redstone: string };
}

export const networks: Record<'testnet' | 'mainnet', Network> = {
  testnet: {
    passphrase: Networks.TESTNET,
    rpcUrl: 'https://soroban-testnet.stellar.org',
    limits: { perSecond: 10 },
    controller: controllers.testnet,
    pools: pools.testnet,
  },
  mainnet: {
    passphrase: Networks.PUBLIC,
    // Lightsail Network, listed as public by developers.stellar.org. It states no number for its limit.
    rpcUrl: 'https://rpc.lightsail.network/',
    limits: { perSecond: 4, atOnce: 8 },
    controller: controllers.mainnet,
    pools: pools.mainnet,
    // `backstopV2` in mainnet.contracts.json of blend-capital/blend-utils.
    backstop: 'CAQQR5SWBXKIGZKPBZDH3KM5GQ5GUTPKB7JAFCINLZBC5WXPJKRG3IM7',
    // From configs/networks.json in XOXNO/rs-lending-xlm.
    oracles: {
      reflector: 'CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN',
      redstone: 'CA526Y2NQWGWVVQ7RFFPGAZMU66PSYJ3UC2MTVAV4ZU7OM5BOPHDXUSG',
    },
  },
};
