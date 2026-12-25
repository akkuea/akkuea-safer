import { expect, test } from 'bun:test';
import { ContractError, encode, type ContractCall } from '@akkuea/safer-soroban';
import { frozenNetwork } from '@akkuea/safer-soroban/testing';
import { readPriceUpdates, summarize } from '../src/price-updates.ts';

const REFLECTOR = 'CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN';
const REDSTONE = 'CA526Y2NQWGWVVQ7RFFPGAZMU66PSYJ3UC2MTVAV4ZU7OM5BOPHDXUSG';
const NOW = 1_800_000_000;

test('measures the time between prices, whatever order they come in', () => {
  expect(summarize('XLM', 'Reflector', [700, 100, 400, 400], 1000)).toEqual({
    asset: 'XLM',
    source: 'Reflector',
    age: 300,
    gaps: [300, 300],
  });
  expect(summarize('XLM', 'Reflector', [], 1000)).toBeNull();
});

test('reads both sources, one in seconds and the other in milliseconds', async () => {
  const seconds = [NOW - 60, NOW - 360].map((time) =>
    encode.struct({ timestamp: encode.u64(BigInt(time)) }),
  );
  const milliseconds = [NOW - 7200, NOW - 100].map((time) =>
    encode.struct({ package_timestamp: encode.u64(BigInt(time) * 1000n) }),
  );
  const updates = await readPriceUpdates(
    frozenNetwork(
      { sequence: 1, closedAt: NOW },
      {
        [`${REFLECTOR} prices`]: encode.vec(seconds),
        [`${REDSTONE} read_price_history`]: encode.vec(milliseconds),
      },
    ),
    { reflector: REFLECTOR, redstone: REDSTONE },
  );
  expect(updates.slice(0, 2)).toEqual([
    { asset: 'XLM', source: 'Reflector', age: 60, gaps: [300] },
    { asset: 'XLM', source: 'RedStone', age: 100, gaps: [7100] },
  ]);
});

test('leaves out a source that keeps no history', async () => {
  const silent = {
    latestLedger: () => Promise.resolve({ sequence: 1, closedAt: NOW }),
    simulate: (call: ContractCall) => Promise.reject(new ContractError(call, 1, 10, 'refused')),
  };
  const oracles = { reflector: REFLECTOR, redstone: REDSTONE };
  expect(await readPriceUpdates(silent, oracles)).toEqual([]);
});
