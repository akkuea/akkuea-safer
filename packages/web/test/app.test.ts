import { describe, expect, test } from 'bun:test';
import { createApp, type AppOptions } from '../src/server/app.ts';
import { parse } from '../src/shared/json.ts';
import type { Lookup } from '../src/shared/loans.ts';
import { exampleLookup } from '../src/client/example.ts';
import { NOBODY } from './network.ts';

const lookup = exampleLookup(1_800_000_000);
const app = (options: Partial<AppOptions> = {}) =>
  createApp({
    read: () => Promise.resolve(lookup),
    assets: new Map([
      ['/', { body: new Blob(['<!doctype html>'], { type: 'text/html' }), hashed: false }],
      ['/main-1.js', { body: new Blob(['1'], { type: 'text/javascript' }), hashed: true }],
    ]),
    ...options,
  });
const ask = (body: string, method = 'POST') =>
  new Request('http://safer.test/api/loans', method === 'POST' ? { method, body } : { method });

describe('loans', () => {
  test('answers with exact numbers, and tells nobody to keep them', async () => {
    const response = await app()(ask(NOBODY));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(parse(await response.text()) as Lookup).toEqual(lookup);
  });

  test.each([
    ['nothing', ''],
    ['something else', 'hello'],
    ['an address with a wrong character', NOBODY.replace('WHF', 'WHG')],
    ['a very long text', '1'.repeat(1000)],
  ])('refuses %s', async (_, body) => {
    const response = await app()(ask(body));
    expect(response.status).toBe(400);
    expect(await response.text()).toBe('{"error":"invalid"}');
  });

  test('takes questions only in a body, which no log keeps', async () => {
    expect((await app()(ask('', 'GET'))).status).toBe(405);
  });

  test('says that the network is unreachable when it fails or takes too long', async () => {
    const errors: unknown[] = [];
    const onError = (error: unknown) => errors.push(error);
    const failing = app({ read: () => Promise.reject(new Error('down')), onError });
    expect((await failing(ask('7'))).status).toBe(502);
    const hanging = app({ read: () => new Promise(() => undefined), patience: 1, onError });
    expect(await (await hanging(ask('7'))).text()).toBe('{"error":"unreachable"}');
    expect(errors).toHaveLength(2);
  });

  test('reads once for the same question, and turns away more than it can take', async () => {
    let reads = 0;
    let finish = () => {
      // Replaced below.
    };
    const read = () => {
      reads++;
      return new Promise<Lookup>((resolve) => {
        finish = () => {
          resolve(lookup);
        };
      });
    };
    const handle = app({ read, most: 1 });
    const same = [handle(ask('7')), handle(ask(' #7 '))];
    await Bun.sleep(1);
    expect((await handle(ask('8'))).status).toBe(503);
    finish();
    expect((await Promise.all(same)).map(({ status }) => status)).toEqual([200, 200]);
    expect(reads).toBe(1);
  });
});

describe('pages', () => {
  const get = (path: string) => app()(new Request(`http://safer.test${path}`));

  test('lets a browser keep what has its content in its name', async () => {
    expect((await get('/main-1.js')).headers.get('cache-control')).toContain('immutable');
    expect((await get('/')).headers.get('cache-control')).toBe('no-cache');
  });

  test('loads nothing from elsewhere and fits in no frame', async () => {
    const policy = (await get('/')).headers.get('content-security-policy') ?? '';
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain('http');
  });

  test('has no other pages', async () => {
    expect((await get('/admin')).status).toBe(404);
    expect((await app()(new Request('http://safer.test/', { method: 'POST' }))).status).toBe(404);
  });
});
