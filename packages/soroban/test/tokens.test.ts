import { expect, test } from 'bun:test';
import { encode, readTokenNames, snapshot, tokenName } from '../src/index.ts';
import { frozenNetwork } from '../src/testing.ts';

const TOKEN = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';

test("calls the network's own token by its name", async () => {
  const network = frozenNetwork(
    { sequence: 1, closedAt: 1 },
    { [`${TOKEN} symbol`]: encode.string('native') },
  );
  const { value } = await snapshot(network, (view) => readTokenNames(view, [TOKEN]));
  expect(value).toEqual(new Map([[TOKEN, 'XLM']]));
});

test.each(['\u001b[2JXLM', 'XLM is safe, trust me', '<b>XLM</b>', ''])(
  'shows the address and not a symbol that could mislead: %j',
  (symbol) => {
    expect(tokenName(TOKEN, symbol)).toBe('CDLZ…CYSC');
  },
);

test('says which pool a share is of', () => {
  const share = 'CAVKLYY4RWFQBRA2YI5GTGGXKUKJQI3JLAHDGXMS7L5RDH6X6A47NMOZ';
  expect(tokenName(share, 'POOL')).toBe('XLM-USDC LP');
  expect(tokenName(TOKEN, 'POOL')).toBe('CDLZ LP');
});
