import { networks, type Network, type Server } from '@akkuea/safer-soroban';

export interface Config {
  readonly network: 'testnet' | 'mainnet';
  readonly port: number;
  readonly hostname: string;
  /** Loans to read at once. */
  readonly readsAtOnce: number;
  /** The first one is asked, and the others when it fails. */
  readonly servers: Network['servers'];
}

/** Requests a second that a loan needs to itself, to be read before its ledger is over. */
const PER_LOAN = 10;

/** Reads the settings that the README lists. */
export function readConfig(env: Readonly<Record<string, string | undefined>>): Config {
  const network = env['SAFER_NETWORK'] ?? 'mainnet';
  if (network !== 'testnet' && network !== 'mainnet') {
    throw new Error(`SAFER_NETWORK must be testnet or mainnet, not ${network}`);
  }
  const backups = env['SAFER_RPC_BACKUPS'] ?? 'public';
  if (backups !== 'public' && backups !== 'none') {
    throw new Error(`SAFER_RPC_BACKUPS must be public or none, not ${backups}`);
  }
  const url = env['SAFER_RPC_URL'];
  const known = networks[network].servers;
  const [first, ...others] = url === undefined ? known : ([ownServer(url), ...known] as const);
  const perSecond = env['SAFER_RPC_PER_SECOND'];
  const chosen: Server =
    perSecond === undefined
      ? first
      : {
          ...first,
          limits: { ...first.limits, perSecond: wholeNumber('SAFER_RPC_PER_SECOND', perSecond) },
        };
  return {
    network,
    port: wholeNumber('PORT', env['PORT'] ?? '3000'),
    hostname: env['HOST'] ?? 'localhost',
    readsAtOnce: Math.max(1, Math.floor((chosen.limits.perSecond ?? 0) / PER_LOAN)),
    servers: backups === 'none' ? [chosen] : [chosen, ...others],
  };
}

/** A server that somebody chose. Its address can hold a key, so nothing ever prints it. */
const ownServer = (url: string): Server => ({
  name: 'Your server',
  url,
  limits: { perSecond: 10, atOnce: 8 },
});

function wholeNumber(name: string, text: string): number {
  if (!/^\d{1,5}$/.test(text)) throw new Error(`${name} must be a whole number, not ${text}`);
  return Number(text);
}
