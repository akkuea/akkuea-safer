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
  expect(tokenName(TOKEN, 'POOL')).toBe(`POOL ${TOKEN.slice(0, 4)}`);
});
