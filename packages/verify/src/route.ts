import { encode } from '@akkuea/safer-soroban';
import { xdr } from '@stellar/stellar-sdk';

const POOLS = 'https://testnet-stellar-swap.xoxno.com/api/v1/pools';

/** The numbers that XOXNO's router gives to each exchange, from the format that they publish. */
const VENUES: Readonly<Record<string, number>> = {
  Soroswap: 0,
  Aquarius: 1,
  Phoenix: 2,
  Sushi: 3,
};

export interface Pool {
  readonly dex: string;
  readonly id: string;
  readonly assets: readonly string[];
}

/** Every pool in their public list that trades one of these for the other. */
export async function poolsFor(from: string, to: string): Promise<Pool[]> {
  const answer = await fetch(POOLS);
  if (!answer.ok) throw new Error(`no list of pools: ${answer.status}`);
  const { pools } = (await answer.json()) as { pools: Pool[] };
  return pools.filter(({ assets }) => assets.includes(from) && assets.includes(to));
}

/** One exchange of everything, in one pool, for XOXNO's router. It refuses less than `least`. */
export function routeThrough(
  { dex, id }: Pool,
  from: string,
  to: string,
  least: bigint,
): xdr.ScVal | null {
  const venue = VENUES[dex];
  if (venue === undefined) return null;
  // Version, from, to, where the least amount is, nobody to credit, one instruction and no weights. Then the
  // instruction: the exchange, everything, the pool, from and to.
  const ops = Uint8Array.of(1, 0, 1, 0, 0, 0, 0, 0, 1, 0, venue, 0, 2, 0, 1);
  const payload = encode.struct({
    amounts: encode.vec([encode.i128(least)]),
    assets: encode.vec([from, to, id].map(encode.address)),
    ops: xdr.ScVal.scvBytes(ops),
  });
  return xdr.ScVal.scvBytes(Uint8Array.fromBase64(payload.toXdr('base64')));
}
