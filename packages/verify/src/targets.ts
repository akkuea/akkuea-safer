import { backstops, pools } from '@akkuea/safer-blend';
import { networks, publicServers, type RequestLimits } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';
import { Asset } from '@stellar/stellar-sdk';

export interface Target {
  readonly passphrase: string;
  /** One server, because a comparison has to say who answered. */
  readonly rpcUrl: string;
  readonly limits: RequestLimits;
  readonly controller: string;
  /** The contract of XLM. */
  readonly lumens: string;
  readonly pools: readonly string[];
  /** Blend's insurance contract, which lists the pools that it rewards. */
  readonly backstop: string;
  /** The two price sources that XOXNO averages. */
  readonly oracles?: { readonly reflector: string; readonly redstone: string };
}

export const targets: Record<keyof typeof networks, Target> = {
  testnet: {
    passphrase: networks.testnet.passphrase,
    rpcUrl: networks.testnet.servers[0].url,
    limits: networks.testnet.servers[0].limits,
    controller: controllers.testnet,
    lumens: Asset.native().contractId(networks.testnet.passphrase),
    pools: pools.testnet,
    backstop: backstops.testnet,
  },
  mainnet: {
    passphrase: networks.mainnet.passphrase,
    // It keeps the events of a week, which is where the borrowers of Blend come from.
    rpcUrl: publicServers.lightsail.url,
    limits: publicServers.lightsail.limits,
    controller: controllers.mainnet,
    lumens: Asset.native().contractId(networks.mainnet.passphrase),
    pools: pools.mainnet,
    backstop: backstops.mainnet,
    // From configs/networks.json in XOXNO/rs-lending-xlm.
    oracles: {
      reflector: 'CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN',
      redstone: 'CA526Y2NQWGWVVQ7RFFPGAZMU66PSYJ3UC2MTVAV4ZU7OM5BOPHDXUSG',
    },
  },
};
