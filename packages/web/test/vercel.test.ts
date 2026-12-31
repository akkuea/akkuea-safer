import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import project from '../../../package.json';
import settings from '../../../vercel.json';
import { buildForVercel } from '../vercel/build.ts';
import { NOBODY } from './network.ts';

let folder = '';
let site = '';
let preview: Bun.Subprocess<'ignore', 'pipe', 'inherit'>;

// Runs the build with Node.js, as Vercel does, and not with the Bun that runs the tests.
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'safer-'));
  await buildForVercel(join(folder, 'output'));
  const script = fileURLToPath(new URL('../vercel/preview.ts', import.meta.url));
  preview = Bun.spawn(['node', script, 'output'], {
    cwd: folder,
    env: {
      PATH: process.env['PATH'],
      PORT: '0',
      SAFER_RPC_URL: 'https://127.0.0.1:1',
      SAFER_RPC_BACKUPS: 'none',
    },
    stdout: 'pipe',
    stderr: 'inherit',
  });
  const { value } = await preview.stdout.getReader().read();
  site = new TextDecoder().decode(value).trim();
});
afterAll(async () => {
  preview.kill();
  await rm(folder, { recursive: true });
});

test('has every file that the page loads, with the same rules as our own server', async () => {
  const page = await fetch(site);
  expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
  const links = [...(await page.text()).matchAll(/(?:src|href)="(\/[^"]+)"/g)];
  expect(links.length).toBeGreaterThanOrEqual(3);
  for (const [, link = ''] of links) {
    const { status, headers } = await fetch(new URL(link, site));
    expect(status).toBe(200);
    expect(headers.get('cache-control')).toContain('immutable');
  }
  expect((await fetch(new URL('/fonts/geist.woff2', site))).status).toBe(200);
  expect((await fetch(new URL('/share.png', site))).status).toBe(200);
  expect((await fetch(new URL('/admin', site))).status).toBe(404);
});

test('answers questions in one function', async () => {
  const ask = (body: string) => fetch(new URL('/api/loans', site), { method: 'POST', body });
  const refused = await ask('hello');
  expect([refused.status, await refused.text()]).toEqual([400, '{"error":"invalid"}']);
  expect(refused.headers.get('cache-control')).toBe('no-store');
  expect((await ask('1'.repeat(100_000))).status).toBe(400);
  expect((await fetch(new URL('/api/loans', site))).status).toBe(405);
  for (const path of ['/api/check', '/api/testnet/loans', '/api/act']) {
    const reply = await fetch(new URL(path, site), { method: 'POST', body: '{}' });
    expect([reply.status, await reply.text()]).toEqual([400, '{"error":"invalid"}']);
  }
  // It gets as far as the network, which this test does not have.
  const unreachable = await ask(NOBODY);
  expect(await unreachable.text()).toBe('{"error":"unreachable"}');
}, 30_000);

test('is built with the same Bun as everywhere else', () => {
  const { packageManager } = project;
  expect(settings.installCommand).toStartWith(`npx --yes ${packageManager} `);
  expect(settings.buildCommand).toStartWith(`npx --yes ${packageManager} `);
});
