import { randomBytes } from 'node:crypto';
import { tellAt } from './alerts.ts';

/** How long the person has to write to their bot. */
const PATIENCE = 5 * 60 * 1000;
/** Seconds that Telegram holds a question while there is no answer. */
const HOLD = 25;

/** What we read of an update. https://core.telegram.org/bots/api#update */
interface Update {
  readonly update_id: number;
  readonly message?: {
    readonly text?: string;
    readonly chat: { readonly id: number; readonly type: string };
  };
}

export interface TelegramOptions {
  /** Takes each line that the person has to read. */
  readonly say: (line: string) => void;
  readonly send?: typeof fetch;
  readonly now?: () => number;
  /** What the person has to send, so that nobody else who finds the bot gets the messages. */
  readonly code?: string;
}

/**
 * Finds the chat of a person with a bot of their own, and sends a message there. Returns the address for
 * alerts, which holds the token of the bot: whoever has it can write as that bot, so nothing here says it,
 * and no error does. Only a private chat will do. In a group or a channel others would read along.
 */
export async function connectTelegram(
  token: string,
  { say, send = fetch, now = Date.now, code = randomBytes(6).toString('hex') }: TelegramOptions,
): Promise<string> {
  if (!/^\d+:[\w-]{20,}$/.test(token)) {
    throw new Error('that is not the token of a bot. It looks like 123456:ABC-DEF…');
  }
  const base = `https://api.telegram.org/bot${token}`;
  const ask = async <T>(method: string, body: Record<string, unknown> = {}): Promise<T> => {
    const answer = await send(`${base}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout((HOLD + 10) * 1000),
    }).catch(() => {
      // The reason would name the address, and the token is in it.
      throw new Error('Telegram did not answer');
    });
    if (answer.status === 401 || answer.status === 404) {
      throw new Error('Telegram does not know that token');
    }
    if (answer.status === 409) {
      throw new Error('something else already reads what that bot gets. Make another one for this');
    }
    if (!answer.ok) throw new Error(`Telegram answered ${answer.status}`);
    return ((await answer.json()) as { result: T }).result;
  };

  const { username } = await ask<{ username: string }>('getMe');
  say(`Open https://t.me/${username}?start=${code} and press Start.`);
  say(`Or send ${code} to @${username} yourself. Waiting for it, five minutes at most.`);

  const until = now() + PATIENCE;
  let offset = 0;
  while (now() < until) {
    const updates = await ask<readonly Update[]>('getUpdates', {
      offset,
      timeout: HOLD,
      allowed_updates: ['message'],
    });
    for (const { update_id, message } of updates) {
      offset = update_id + 1;
      if (!message?.text?.split(/\s+/).includes(code)) continue;
      if (message.chat.type !== 'private') {
        say(
          'That came from a group, where others would read your alerts. Write to the bot itself.',
        );
        continue;
      }
      const address = `${base}/sendMessage?chat_id=${message.chat.id}`;
      await tellAt(address, send)('Safer will write to you here, and only here.');
      return address;
    }
  }
  throw new Error('nobody wrote to the bot. Run it again when you are ready');
}
