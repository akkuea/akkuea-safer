import { describe, expect, test } from 'bun:test';
import { parseWad } from '@akkuea/safer-core';
import { parseAmount } from '../src/client/actions.ts';
import { hrefOf, parseRoute, type Route } from '../src/client/route.ts';
import { parse, stringify } from '../src/shared/json.ts';
import { parseQuery } from '../src/shared/query.ts';
import { NOBODY } from './network.ts';

const wad = parseWad;

describe('amounts', () => {
  test.each([
    ['1,234.5', '1234.5'],
    ['1234,5', '1234.5'],
    ['.5', '0.5'],
    ['', '0'],
    ['12.', '12'],
  ])('understand what people type: %s', (text, expected) => {
    expect(parseAmount(text)).toBe(wad(expected));
  });

  test.each(['abc', '1.2.3', '-5', '1e9'])('wait while it is not a number: %s', (text) => {
    expect(parseAmount(text)).toBeNull();
  });
});

describe('addresses', () => {
  test('accept an address or an account number, however it was pasted', () => {
    expect(parseQuery(`  ${NOBODY.toLowerCase()}\n`)).toEqual({ kind: 'address', address: NOBODY });
    expect(parseQuery('#0127')).toEqual({ kind: 'account', account: '127' });
    for (const text of ['', 'hello', '-1', NOBODY.slice(1), '12345678901']) {
      expect(parseQuery(text)).toBeNull();
    }
  });

  const routes: Route[] = [
    { page: 'home' },
    { page: 'method' },
    { page: 'overview', of: 'example' },
    { page: 'scenario', of: NOBODY },
    { page: 'tower', of: NOBODY },
    { page: 'tower', of: `testnet/${NOBODY}`, loan: 'xoxno-127' },
    { page: 'loan', of: '127', loan: 'xoxno-127' },
    { page: 'loan', of: `testnet/${NOBODY}`, loan: 'xoxno-127' },
    { page: 'app' },
    { page: 'demo' },
    { page: 'practice' },
    { page: 'practice', like: { protocol: 'blend', health: '1.07' } },
    { page: 'net', net: 'safer-net-1.1_10.AAAA==' },
    { page: 'net', net: 'safer-net-1.1_10.AAAA==', then: 'safer-net-1.1_5.BBBB' },
  ];
  test.each(routes)('lead back to the same page: %j', (route) => {
    expect(parseRoute(hrefOf(route))).toEqual(route);
  });

  test('a copy can be asked for with fewer decimals, and not with something else', () => {
    const like = (health: string) => parseRoute(`#/practice/xoxno/${health}`);
    const half = { page: 'practice', like: { protocol: 'xoxno', health: '1.50' } } as const;
    expect([like('1.5'), like('1.50')]).toEqual([half, half]);
    expect(like('2')).toMatchObject({ like: { health: '2.00' } });
    expect([like('1.505'), like('x')]).toEqual([{ page: 'practice' }, { page: 'practice' }]);
  });

  test.each(['', '#', '#/at', '#/at/nonsense', '#/testnet', '#/net', '#/somewhere'])(
    'fall back to the start: %s',
    (hash) => {
      expect(parseRoute(hash)).toEqual({ page: 'home' });
    },
  );
});

test('JSON keeps every digit', () => {
  const value = { exact: 123456789012345678901234567890n, list: [1n, 'one', null] };
  expect(parse(stringify(value))).toEqual(value);
});
