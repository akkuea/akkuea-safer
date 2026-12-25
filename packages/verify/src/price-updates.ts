import { ContractError, decode, encode, snapshot, type Transport } from '@akkuea/safer-soroban';

const { option, struct, u64, vec } = decode;

const reflectorPrices = option(vec(struct({ timestamp: u64 })));
const redstonePrices = vec(struct({ package_timestamp: u64 }));

/** The same asset, as each source calls it. */
const FEEDS = [
  { asset: 'XLM', reflector: 'XLM', redstone: 'XLM' },
  { asset: 'USDC', reflector: 'USDC', redstone: 'USDC' },
  { asset: 'EURC', reflector: 'EURC', redstone: 'EUROC' },
  { asset: 'BTC', reflector: 'BTC', redstone: 'BTC' },
];
/** The most that each source remembers and gives in one call. */
const REFLECTOR_ROUNDS = 20;
const REDSTONE_WRITES = 10;

export interface PriceUpdates {
  readonly asset: string;
  readonly source: 'Reflector' | 'RedStone';
  /** Seconds since the newest price. */
  readonly age: number;
  /** Seconds between each price and the next, oldest first. */
  readonly gaps: readonly number[];
}

/** Reads how often each source has published lately, from the history that it keeps on chain. */
export async function readPriceUpdates(
  transport: Transport,
  oracles: { reflector: string; redstone: string },
): Promise<PriceUpdates[]> {
  const updates: PriceUpdates[] = [];
  for (const { asset, reflector, redstone } of FEEDS) {
    const reflectorCall = {
      contract: oracles.reflector,
      method: 'prices',
      args: [encode.variant('Other', encode.symbol(reflector)), encode.u32(REFLECTOR_ROUNDS)],
    };
    const redstoneCall = {
      contract: oracles.redstone,
      method: 'read_price_history',
      args: [encode.string(redstone), encode.u32(REDSTONE_WRITES)],
    };
    const { ledger, value } = await snapshot(transport, (view) =>
      Promise.all([
        view(reflectorCall, reflectorPrices)
          .then((prices) => (prices ?? []).map(({ timestamp }) => Number(timestamp)))
          .catch(noHistory),
        view(redstoneCall, redstonePrices)
          .then((prices) => prices.map((price) => Number(price.package_timestamp / 1000n)))
          .catch(noHistory),
      ]),
    );
    const [rounds, writes] = value;
    updates.push(
      ...[
        summarize(asset, 'Reflector', rounds, ledger.closedAt),
        summarize(asset, 'RedStone', writes, ledger.closedAt),
      ].filter((summary) => summary !== null),
    );
  }
  return updates;
}

export function summarize(
  asset: string,
  source: PriceUpdates['source'],
  times: readonly number[],
  now: number,
): PriceUpdates | null {
  const sorted = [...new Set(times)].sort((a, b) => a - b);
  const newest = sorted.at(-1);
  if (newest === undefined) return null;
  const gaps = sorted.slice(1).map((time, index) => time - (sorted[index] ?? time));
  return { asset, source, age: now - newest, gaps };
}

/** A source without this asset, or a version of its contract without a history. */
function noHistory(error: unknown): number[] {
  if (error instanceof ContractError) return [];
  throw error;
}
