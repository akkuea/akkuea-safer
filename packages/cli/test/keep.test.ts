import { afterAll, expect, test } from 'bun:test';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { addressIn, keepAddress, placeFor } from '../src/keep.ts';

const folder = await mkdtemp(join(tmpdir(), 'safer-keep-'));
afterAll(() => rm(folder, { recursive: true }));

test('keeps the address where only its owner can read it', async () => {
  const env = { XDG_CONFIG_HOME: join(folder, 'one') };
  const place = placeFor(env);
  expect(await addressIn(env)).toBeUndefined();
  await keepAddress(place, 'https://example.com/a');
  expect(await addressIn(env)).toBe('https://example.com/a');
  expect((await stat(place)).mode & 0o777).toBe(0o600);
  // A file that others could read stops being one.
  const open = placeFor({ XDG_CONFIG_HOME: folder });
  await keepAddress(open, 'x');
  await writeFile(open, 'x', { mode: 0o644 });
  await keepAddress(open, 'https://example.com/b');
  expect((await stat(open)).mode & 0o777).toBe(0o600);
});

test('the environment wins, and an empty one means silence', async () => {
  const env = { XDG_CONFIG_HOME: join(folder, 'two') };
  await keepAddress(placeFor(env), 'https://example.com/kept');
  const said = 'https://example.com/said';
  expect(await addressIn({ ...env, SAFER_ALERTS: said })).toBe(said);
  expect(await addressIn({ ...env, SAFER_ALERTS: '' })).toBeUndefined();
  expect(placeFor({})).toBe(join(homedir(), '.config', 'safer', 'alerts'));
});
