import { Networks } from '@stellar/stellar-sdk';
import type { RequestLimits } from './requests.ts';

export interface Network {
  readonly passphrase: string;
  /** A public server that needs no account. */
  readonly rpcUrl: string;
  /** What to ask of that server. Below what it allows, because others use it too. */
  readonly limits: RequestLimits;
}

export const networks: Record<'testnet' | 'mainnet', Network> = {
  testnet: {
    passphrase: Networks.TESTNET,
    rpcUrl: 'https://soroban-testnet.stellar.org',
    limits: { perSecond: 10 },
  },
  mainnet: {
    passphrase: Networks.PUBLIC,
    // By Lightsail Network. developers.stellar.org lists it among the public servers. It has limits
    // but does not say which.
    rpcUrl: 'https://rpc.lightsail.network/',
    limits: { perSecond: 4, atOnce: 8 },
  },
};
