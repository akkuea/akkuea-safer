import { expect, test } from 'bun:test';
import { alertsWith, tellAt } from '../src/alerts.ts';

const HOUR = 60 * 60 * 1000;

/** Sends one message to an address, and says what went out. */
async function sent(address: string) {
  const requests: { to: string; type: string | null; body: string }[] = [];
  const send = async (input: string, init?: RequestInit) => {
    const request = new Request(input, init);
    expect(request.method).toBe('POST');
    expect(init?.redirect).toBe('error');
    const type = request.headers.get('content-type');
    requests.push({ to: request.url, type, body: await request.text() });
    return new Response(null, { status: 204 });
  };
  await tellAt(address, send as unknown as typeof fetch)('Health is 1.12');
  expect(requests).toHaveLength(1);
  return requests[0];
}

test('sends plain text to ntfy, or to a server of theirs', async () => {
  expect(await sent('https://ntfy.sh/a-name-to-guess')).toEqual({
    to: 'https://ntfy.sh/a-name-to-guess',
    type: 'text/plain',
    body: 'Health is 1.12',
  });
});

test('sends each chat what its documentation asks for', async () => {
  const telegram = await sent('https://api.telegram.org/bot12:ab/sendMessage?chat_id=-34');
  expect(telegram).toEqual({
    to: 'https://api.telegram.org/bot12:ab/sendMessage',
    type: 'application/json',
    body: '{"chat_id":"-34","text":"Health is 1.12"}',
  });
  const discord = await sent('https://discord.com/api/webhooks/1/ab');
  expect(discord?.body).toBe('{"content":"Health is 1.12"}');
  const slack = await sent('https://hooks.slack.com/services/T0/B0/ab');
  expect(slack?.body).toBe('{"text":"Health is 1.12"}');
});

test('says what went wrong without the address, which is a secret', async () => {
  const address = 'https://ntfy.sh/a-name-to-guess';
  const failing = (send: () => Promise<Response>) =>
    tellAt(address, send as unknown as typeof fetch)('hello').catch(String);
  const refused = await failing(() => Promise.resolve(new Response(null, { status: 403 })));
  expect(refused).toBe('Error: the answer was 403');
  const down = await failing(() => Promise.reject(new Error(`cannot reach ${address}`)));
  expect(down).toBe('Error: nobody answered');
  for (const wrong of ['http://ntfy.sh/a-name', 'a-name', 'file:///etc/passwd']) {
    expect(() => tellAt(wrong)).toThrow('SAFER_ALERTS is not an address that starts with https://');
  }
});

test('says the same thing again only after six hours', async () => {
  const heard: string[] = [];
  let time = 0;
  const tell = (text: string) => Promise.resolve(void heard.push(text));
  const alerts = alertsWith(
    tell,
    () => undefined,
    () => time,
  );
  await alerts.tell('close', '1.14');
  time = 6 * HOUR - 1;
  await alerts.tell('close', '1.13');
  await alerts.tell('short', 'no money');
  time = 6 * HOUR;
  await alerts.tell('close', '1.12');
  expect(heard).toEqual(['1.14', 'no money', '1.12']);
});

test('tries again at the next look when it did not arrive, and insists at the end', async () => {
  const said: string[] = [];
  const answers = [false, true, false, false, true, false, false, false];
  const alerts = alertsWith(
    () => (answers.shift() ? Promise.resolve() : Promise.reject(new Error('nobody answered'))),
    (line) => said.push(line),
  );
  expect(await alerts.tell('close', 'near')).toBe(false);
  expect(said).toEqual(['Could not send an alert: nobody answered']);
  expect(await alerts.tell('close', 'near')).toBe(true);
  expect(await alerts.insist('paid')).toBe(true);
  expect(await alerts.insist('paid')).toBe(false);
  expect(answers).toEqual([]);
});

test('without an address there is nobody to tell, and that is no failure', async () => {
  const alerts = alertsWith(undefined, () => undefined);
  expect(await alerts.tell('close', 'near')).toBe(true);
  expect(await alerts.insist('paid')).toBe(true);
});
