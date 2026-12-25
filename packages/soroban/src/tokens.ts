import { string } from './decode.ts';
import { poolShares } from './pool-shares.ts';
import type { View } from './snapshot.ts';

/** Reads what each token calls itself, ready to show, by the token's address. */
export async function readTokenNames(
  view: View,
  tokens: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  return new Map(
    await Promise.all(
      tokens.map(async (token) => {
        const symbol = await view({ contract: token, method: 'symbol' }, string);
        return [token, tokenName(token, symbol)] as const;
      }),
    ),
  );
}

/**
 * A name that is safe to show. Anyone can deploy a token, so a symbol that is not plain text gives
 * way to the start and end of the address.
 */
export function tokenName(token: string, symbol: string): string {
  // The contract of the network's own token calls itself this.
  if (symbol === 'native') return 'XLM';
  // Shares of every liquidity pool call themselves this, so say of which.
  if (symbol === 'POOL') return `${poolShares.get(token) ?? token.slice(0, 4)} LP`;
  return /^[A-Za-z0-9]{1,12}$/.test(symbol) ? symbol : shorten(token);
}

/** `CDLZ…CYSC` */
export const shorten = (address: string): string => `${address.slice(0, 4)}…${address.slice(-4)}`;
