import { expect, test } from 'bun:test';
import { networks, publicServers } from '@akkuea/safer-soroban';
import { buildAssets } from '../src/server/assets.ts';
import { readConfig } from '../src/server/config.ts';

test('bundles a page whose every file is there', async () => {
  const assets = await buildAssets();
  const page = await assets.get('/')?.body.text();
  const links = [...(page ?? '').matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(
    ([, link = '']) => link,
  );
  expect(links.length).toBeGreaterThanOrEqual(3);
  for (const link of links) expect([...assets.keys()]).toContain(link);
  const styles = [...assets].find(([path]) => path.endsWith('.css'));
  const fonts = [...((await styles?.[1].body.text()) ?? '').matchAll(/url\("?([^")]+)"?\)/g)];
  expect(fonts.map(([, font = '']) => font)).toEqual([
    '/fonts/geist.woff2',
    '/fonts/geist-mono.woff2',
    '/fonts/archivo.woff2',
  ]);
  for (const [, font = ''] of fonts) expect(assets.has(font)).toBe(true);

  // The picture that other sites show next to a link.
  expect(page).toContain('https://safer.acachete.xyz/share.png');
  expect(assets.get('/share.png')?.body.type).toBe('image/png');
});

test('reads mainnet from public servers, and only on this computer, unless told otherwise', () => {
  expect(readConfig({})).toEqual({
    network: 'mainnet',
    port: 3000,
    hostname: 'localhost',
    readsAtOnce: 2,
    servers: networks.mainnet.servers,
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
    servers: [
      { name: 'Your server', url: 'https://rpc.example', limits: { perSecond: 50, atOnce: 8 } },
      ...networks.testnet.servers,
    ],
  });
  expect(readConfig({ ...settings, SAFER_RPC_BACKUPS: 'none' }).servers).toHaveLength(1);
  const [slower] = readConfig({ SAFER_RPC_PER_SECOND: '5' }).servers;
  expect(slower).toEqual({ ...publicServers.gateway, limits: { perSecond: 5, atOnce: 8 } });
});

test.each([
  { SAFER_NETWORK: 'moon' },
  { SAFER_RPC_BACKUPS: 'some' },
  { PORT: 'http' },
  { SAFER_RPC_PER_SECOND: '-1' },
])('refuses a setting that makes no sense: %j', (settings) => {
  expect(() => readConfig(settings)).toThrow(Object.keys(settings)[0] ?? '');
});
