import { expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';

const main = fileURLToPath(new URL('../src/main.ts', import.meta.url));

function safer(...args: string[]) {
  const { exitCode, stdout, stderr } = Bun.spawnSync(['bun', main, ...args]);
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

test('explains itself', () => {
  expect(safer('--help')).toMatchObject({ exitCode: 0, stderr: '' });
  expect(safer('--help').stdout).toContain('safer xoxno <account number>');
});

test.each([
  ['say which position to read', []],
  ['unknown protocol: aave', ['aave', '1']],
  ['not an account number: G123', ['xoxno', 'G123']],
  ['say which position to read', ['follow']],
  ['unknown protocol: aave', ['follow', 'aave', '1']],
  ['not a number of seconds: 0', ['follow', 'xoxno', '1', '--every', '0']],
  ['unknown network: moon', ['xoxno', '1', '--network', 'moon']],
])('refuses before it reads anything: %s', (reason, args) => {
  const { exitCode, stdout, stderr } = safer(...args);
  expect({ exitCode, stdout }).toEqual({ exitCode: 1, stdout: '' });
  expect(stderr).toStartWith(`safer: ${reason}\n`);
});

test('refuses an address for alerts that is not safe, and does not repeat it', () => {
  const { exitCode, stderr } = Bun.spawnSync(['bun', main, 'watch', 'safer-net-1.1_10.AAAA'], {
    env: { ...process.env, SAFER_ALERTS: 'http://example.com/secret' },
  });
  expect(exitCode).toBe(1);
  expect(stderr.toString()).toBe(
    'safer: SAFER_ALERTS is not an address that starts with https://\n',
  );
});
