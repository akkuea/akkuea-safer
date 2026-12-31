import { expect, test } from 'bun:test';
import { connectTelegram } from '../src/telegram.ts';

const TOKEN = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';
const CODE = 'c0de';

const from = (update_id: number, text: string | undefined, type = 'private', id = 7) => ({
  update_id,
  message: { chat: { id, type }, ...(text !== undefined && { text }) },
});

/** Telegram, as far as this needs it: each question about messages gets the next batch. */
async function connecting(batches: unknown[][], fails: Record<string, number | Error> = {}) {
  const asked: { method: string; body: Record<string, unknown> }[] = [];
  const said: string[] = [];
  let time = 0;
  const send = (address: string, init: { body: string }) => {
    const [, token, method = ''] =
      /^https:\/\/api\.telegram\.org\/bot([^/]+)\/(\w+)$/.exec(address) ?? [];
    expect(token).toBe(TOKEN);
    asked.push({ method, body: JSON.parse(init.body) as Record<string, unknown> });
    const failure = fails[method];
    if (failure instanceof Error) return Promise.reject(failure);
    if (failure !== undefined) return Promise.resolve(new Response('{}', { status: failure }));
    time += 25_000;
    const result = method === 'getMe' ? { username: 'my_bot' } : (batches.shift() ?? []);
    return Promise.resolve(Response.json({ ok: true, result }));
  };
  const address = await connectTelegram(TOKEN, {
    say: (line) => said.push(line),
    send: send as unknown as typeof fetch,
    now: () => time,
    code: CODE,
  }).catch(String);
  return { address, asked, said };
}

test('finds the private chat of whoever presses Start, and writes there', async () => {
  const { address, asked, said } = await connecting([[], [from(41, `/start ${CODE}`)]]);
  expect(address).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage?chat_id=7`);
  expect(said[0]).toBe(`Open https://t.me/my_bot?start=${CODE} and press Start.`);
  expect(asked.at(-1)).toEqual({
    method: 'sendMessage',
    body: { chat_id: '7', text: 'Safer will write to you here, and only here.' },
  });
  // Whoever reads the screen, or a log, does not get the bot.
  expect(said.join()).not.toContain(TOKEN);
});

test('takes nobody else, and no group', async () => {
  const strangers = [
    from(41, '/start'),
    from(42, undefined),
    from(43, `x${CODE}`),
    { update_id: 44 },
    from(45, `/start ${CODE}`, 'group', -8),
    from(46, `/start ${CODE}`, 'channel', -9),
  ];
  const { address, asked, said } = await connecting([strangers, [from(47, CODE)]]);
  expect(address).toEndWith('?chat_id=7');
  expect(said.filter((line) => line.includes('group'))).toHaveLength(2);
  const questions = asked.filter(({ method }) => method === 'getUpdates');
  expect(questions.map(({ body }) => body['offset'])).toEqual([0, 47]);
});

test('gives up when nobody writes', async () => {
  const { address, asked } = await connecting([]);
  expect(address).toContain('nobody wrote to the bot');
  expect(asked.length).toBeLessThan(15);
});

test('says what is wrong, and never with the token', async () => {
  const leaky = new Error(`cannot reach https://api.telegram.org/bot${TOKEN}/getMe`);
  const wrong: [Record<string, number | Error>, string][] = [
    [{ getMe: 401 }, 'Telegram does not know that token'],
    [{ getMe: 404 }, 'Telegram does not know that token'],
    [{ getMe: leaky }, 'Telegram did not answer'],
    [{ getUpdates: 409 }, 'something else already reads'],
    [{ getUpdates: 500 }, 'Telegram answered 500'],
    [{ sendMessage: 403 }, 'the answer was 403'],
  ];
  for (const [fails, reason] of wrong) {
    const { address, said } = await connecting([[from(1, CODE)]], fails);
    expect(address).toStartWith('Error: ');
    expect(address).toContain(reason);
    expect(address + said.join()).not.toContain(TOKEN);
  }
  const nonsense = await connectTelegram('my secret', { say: () => undefined }).catch(String);
  expect(nonsense).toContain('not the token of a bot');
  expect(nonsense).not.toContain('my secret');
});

test('makes a code of its own, that nobody can guess', async () => {
  const codes = await Promise.all(
    [1, 2].map(async () => {
      const said: string[] = [];
      const send = (address: string) =>
        Promise.resolve(
          address.endsWith('getMe')
            ? Response.json({ result: { username: 'my_bot' } })
            : new Response('{}', { status: 500 }),
        );
      const say = (line: string) => said.push(line);
      await connectTelegram(TOKEN, { say, send: send as unknown as typeof fetch }).catch(String);
      return /start=([0-9a-f]{12}) /.exec(said[0] ?? '')?.[1];
    }),
  );
  expect(codes[0]).toBeDefined();
  expect(codes[0]).not.toBe(codes[1]);
});
