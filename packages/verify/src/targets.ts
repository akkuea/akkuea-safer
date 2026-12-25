import { pools } from '@akkuea/safer-blend';
import { networks, type Network } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';

export interface Target extends Network {
  readonly controller: string;
  readonly pools: readonly string[];
  /** Blend's insurance contract, which lists the pools that it rewards. */
  readonly backstop?: string;
  /** The two price sources that XOXNO averages. */
  readonly oracles?: { readonly reflector: string; readonly redstone: string };
}

export const targets: Record<keyof typeof networks, Target> = {
  testnet: { ...networks.testnet, controller: controllers.testnet, pools: pools.testnet },
  mainnet: {
    ...networks.mainnet,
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
