import { expect, test } from 'bun:test';
import { snippetsOf } from '../snippets.ts';

test('takes the code out of a guide, and declares what it does not make', () => {
  const guide = [
    '# A guide',
    '```bash',
    'npm install',
    '```',
    '```ts',
    'const net = await nets.sign(wallet, wish);',
    '```',
    'and then',
    '```ts',
    'console.log(net);',
    '```',
  ].join('\n');
  const [first = '', second = '', ...others] = snippetsOf(guide);
  expect(others).toEqual([]);
  expect(first).toContain('const net = await nets.sign(wallet, wish);');
  expect(first).toContain("declare const wallet: import('@akkuea/safer').Wallet;");
  expect(first).not.toContain('declare const net:');
  expect(second).toContain('declare const net: string;');
  expect(second).not.toContain('nets.sign');
});
