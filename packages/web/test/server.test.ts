import { expect, test } from 'bun:test';
import { buildAssets } from '../src/server/assets.ts';
import { readConfig } from '../src/server/config.ts';

test('bundles a page whose every file is there', async () => {
  const assets = await buildAssets();
  const page = await assets.get('/')?.body.text();
  const links = [...(page ?? '').matchAll(/(?:src|href)="([^"]+)"/g)].map(([, link = '']) => link);
  expect(links.length).toBeGreaterThanOrEqual(3);
  for (const link of links) expect([...assets.keys()]).toContain(link);
  const styles = [...assets].find(([path]) => path.endsWith('.css'));
  const fonts = [...((await styles?.[1].body.text()) ?? '').matchAll(/url\("?([^")]+)"?\)/g)];
  expect(fonts.map(([, font = '']) => font)).toEqual([
    '/fonts/geist.woff2',
    '/fonts/geist-mono.woff2',
  ]);
  expect(assets.has('/fonts/geist.woff2')).toBe(true);
});

test('reads mainnet from a public server, and only on this computer, unless told otherwise', () => {
  expect(readConfig({})).toEqual({
    network: 'mainnet',
    port: 3000,
    hostname: 'localhost',
    readsAtOnce: 1,
    rpc: { url: 'https://rpc.lightsail.network/', limits: { perSecond: 4, atOnce: 8 } },
  });
  const settings = {
    SAFER_NETWORK: 'testnet',
    SAFER_RPC_URL: 'https://rpc.example',
    SAFER_RPC_PER_SECOND: '50',
    PORT: '8080',
    HOST: '0.0.0.0',
  };
  expect(readConfig(settings)).toEqual({
    network: 'testnet',
    port: 8080,
    hostname: '0.0.0.0',
    readsAtOnce: 5,
    rpc: { url: 'https://rpc.example', limits: { perSecond: 50 } },
  });
});

test.each([{ SAFER_NETWORK: 'moon' }, { PORT: 'http' }, { SAFER_RPC_PER_SECOND: '-1' }])(
  'refuses a setting that makes no sense: %j',
  (settings) => {
    expect(() => readConfig(settings)).toThrow(Object.keys(settings)[0] ?? '');
  },
);
