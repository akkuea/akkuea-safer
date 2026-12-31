import { expect, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import { askSecret } from '../src/secret.ts';

/** A terminal where somebody types these. */
async function typing(...keys: string[]) {
  const shown: string[] = [];
  const modes: boolean[] = [];
  const terminal = Object.assign(new EventEmitter(), {
    isTTY: true,
    setRawMode: (raw: boolean) => modes.push(raw),
    resume: () => undefined,
    pause: () => undefined,
  });
  const answer = askSecret('Token: ', terminal as never, (text) => shown.push(text)).catch(String);
  for (const key of keys) terminal.emit('data', Buffer.from(key));
  expect(terminal.listenerCount('data')).toBe(0);
  expect(modes).toEqual([true, false]);
  return { answer: await answer, shown: shown.join('') };
}

test('takes what is typed or pasted, and shows none of it', async () => {
  expect(await typing('12', '3:abX', '\u007f', 'c\r')).toEqual({
    answer: '123:abc',
    shown: 'Token: \n',
  });
  expect((await typing('123:abc\n')).answer).toBe('123:abc');
});

test('stops when they say so', async () => {
  expect((await typing('12', '\u0003')).answer).toBe('Error: stopped');
});
