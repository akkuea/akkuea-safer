import { networks, type RequestLimits } from '@akkuea/safer-soroban';

export interface Config {
  readonly network: 'testnet' | 'mainnet';
  readonly port: number;
  readonly hostname: string;
  readonly rpc: { readonly url: string; readonly limits: RequestLimits };
}

/** Reads the settings that the README lists. */
export function readConfig(env: Readonly<Record<string, string | undefined>>): Config {
  const network = env['SAFER_NETWORK'] ?? 'mainnet';
  if (network !== 'testnet' && network !== 'mainnet') {
    throw new Error(`SAFER_NETWORK must be testnet or mainnet, not ${network}`);
  }
  const { rpcUrl, limits } = networks[network];
  const url = env['SAFER_RPC_URL'] ?? rpcUrl;
  const perSecond = env['SAFER_RPC_PER_SECOND'];
  return {
    network,
    port: wholeNumber('PORT', env['PORT'] ?? '3000'),
    hostname: env['HOST'] ?? 'localhost',
    rpc: {
      url,
      limits:
        perSecond === undefined
          ? limits
          : { ...limits, perSecond: wholeNumber('SAFER_RPC_PER_SECOND', perSecond) },
    },
  };
}

function wholeNumber(name: string, text: string): number {
  if (!/^\d{1,5}$/.test(text)) throw new Error(`${name} must be a whole number, not ${text}`);
  return Number(text);
}
