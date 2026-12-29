import { Networks } from '@stellar/stellar-sdk';
import { withFallback, type FallbackOptions } from './fallback.ts';
import type { RequestLimits } from './requests.ts';
import { rpcTransport, type Transport } from './transport.ts';

export interface Server {
  /** Who runs it, to say which one failed. */
  readonly name: string;
  readonly url: string;
  /** What to ask of it. Below what it allows, because others use it too. */
  readonly limits: RequestLimits;
}

/**
 * The public servers of mainnet that need no account, from the list on developers.stellar.org. Each
 * is run by somebody else. Their limits are from docs/rpc.md, where we measured them.
 */
export const publicServers = {
  gateway: {
    name: 'Gateway',
    url: 'https://soroban-rpc.mainnet.stellar.gateway.fm',
    limits: { perSecond: 20, atOnce: 8 },
  },
  ankr: {
    name: 'Ankr',
    url: 'https://rpc.ankr.com/stellar_soroban',
    limits: { perSecond: 15, atOnce: 8 },
  },
  sorobanRpc: {
    name: 'SorobanRPC',
    url: 'https://mainnet.sorobanrpc.com',
    limits: { perSecond: 4, atOnce: 8 },
  },
  lightsail: {
    name: 'Lightsail',
    url: 'https://rpc.lightsail.network/',
    limits: { perSecond: 4, atOnce: 8 },
  },
} as const satisfies Record<string, Server>;

export interface Network {
  readonly passphrase: string;
  /** Public servers that need no account. The first one is asked, and the others when it fails. */
  readonly servers: readonly [Server, ...Server[]];
}

export const networks: Record<'testnet' | 'mainnet', Network> = {
  testnet: {
    passphrase: Networks.TESTNET,
    servers: [
      {
        name: 'Stellar',
        url: 'https://soroban-testnet.stellar.org',
        limits: { perSecond: 10 },
      },
    ],
  },
  mainnet: {
    passphrase: Networks.PUBLIC,
    servers: [
      publicServers.gateway,
      publicServers.ankr,
      publicServers.sorobanRpc,
      publicServers.lightsail,
    ],
  },
};

/** Reads through these servers, in this order. */
export function connect(
  { passphrase, servers }: Network,
  options: Omit<FallbackOptions, 'onFailure'> & {
    readonly onFailure?: ((server: string, error: unknown) => void) | undefined;
    /** Milliseconds to wait for a server when there is another one to ask. They take 0.1 to 0.3 s. */
    readonly patience?: number;
    /** Only for servers on this machine. */
    readonly allowHttp?: boolean;
  } = {},
): Transport {
  const { onFailure, patience = 4_000, allowHttp = false, ...rest } = options;
  const isAlone = servers.length === 1;
  const transports = servers.map(({ url, limits }) =>
    rpcTransport({
      url,
      networkPassphrase: passphrase,
      allowHttp,
      // With another one at hand, there is no point in insisting.
      ...(isAlone ? { limits } : { limits: { ...limits, attempts: 1 }, timeout: patience }),
    }),
  );
  const [only] = transports;
  if (isAlone && only) return only;
  return withFallback(transports, {
    ...rest,
    onFailure: (index, error) => onFailure?.(servers[index]?.name ?? '', error),
  });
}
