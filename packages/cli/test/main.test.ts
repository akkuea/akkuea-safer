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
  ['unknown network: moon', ['xoxno', '1', '--network', 'moon']],
  ['--rpc is required on mainnet', ['xoxno', '1', '--network', 'mainnet']],
])('refuses before it reads anything: %s', (reason, args) => {
  const { exitCode, stdout, stderr } = safer(...args);
  expect({ exitCode, stdout }).toEqual({ exitCode: 1, stdout: '' });
  expect(stderr).toStartWith(`safer: ${reason}\n`);
});
