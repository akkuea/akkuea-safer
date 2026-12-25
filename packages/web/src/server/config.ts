import { networks, type RequestLimits } from '@akkuea/safer-soroban';

export interface Config {
  readonly network: 'testnet' | 'mainnet';
  readonly port: number;
  readonly hostname: string;
  /** Loans to read at once. */
  readonly readsAtOnce: number;
  readonly rpc: { readonly url: string; readonly limits: RequestLimits };
}

/** Requests a second that a loan needs to itself, to be read before its ledger is over. */
const PER_LOAN = 10;

/** Reads the settings that the README lists. */
export function readConfig(env: Readonly<Record<string, string | undefined>>): Config {
  const network = env['SAFER_NETWORK'] ?? 'mainnet';
  if (network !== 'testnet' && network !== 'mainnet') {
    throw new Error(`SAFER_NETWORK must be testnet or mainnet, not ${network}`);
  }
  const { rpcUrl, limits } = networks[network];
  const url = env['SAFER_RPC_URL'] ?? rpcUrl;
  const perSecond = env['SAFER_RPC_PER_SECOND'];
  const chosen =
    perSecond === undefined
      ? limits
      : { ...limits, perSecond: wholeNumber('SAFER_RPC_PER_SECOND', perSecond) };
  return {
    network,
    port: wholeNumber('PORT', env['PORT'] ?? '3000'),
    hostname: env['HOST'] ?? 'localhost',
    readsAtOnce: Math.max(1, Math.floor((chosen.perSecond ?? 0) / PER_LOAN)),
    rpc: { url, limits: chosen },
  };
}

function wholeNumber(name: string, text: string): number {
  if (!/^\d{1,5}$/.test(text)) throw new Error(`${name} must be a whole number, not ${text}`);
  return Number(text);
}
