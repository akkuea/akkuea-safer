/** Takes a message to a person. Rejects when it did not arrive. */
export type Tell = (text: string) => Promise<void>;

/** How long to wait for whoever takes the message. Looking at the loan matters more. */
const PATIENCE = 5_000;
/** The same thing is worth saying again after this long, while it lasts. */
const AGAIN = 6 * 60 * 60 * 1000;

/** What each service wants to receive, as its own documentation says. */
function requestFor(url: URL, text: string): { to: string; json?: unknown } {
  switch (url.hostname) {
    // https://core.telegram.org/bots/api#sendmessage
    case 'api.telegram.org': {
      const chat = url.searchParams.get('chat_id');
      return { to: `${url.origin}${url.pathname}`, json: { chat_id: chat, text } };
    }
    // https://docs.discord.com/developers/resources/webhook#execute-webhook
    case 'discord.com':
      return { to: url.href, json: { content: text } };
    // https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks
    case 'hooks.slack.com':
      return { to: url.href, json: { text } };
    // https://docs.ntfy.sh/publish, and whatever else takes plain text.
    default:
      return { to: url.href };
  }
}

/**
 * Sends messages to an address on the web that belongs to whoever wants to hear. Such an address is a
 * secret: whoever knows it can write to that person, or read what they get. So no error repeats it.
 */
export function tellAt(address: string, send: typeof fetch = fetch): Tell {
  const url = URL.canParse(address) ? new URL(address) : null;
  if (url?.protocol !== 'https:') {
    throw new Error('SAFER_ALERTS is not an address that starts with https://');
  }
  return async (text) => {
    const { to, json } = requestFor(url, text);
    const answer = await send(to, {
      method: 'POST',
      headers: { 'content-type': json === undefined ? 'text/plain' : 'application/json' },
      body: json === undefined ? text : JSON.stringify(json),
      // Somewhere else is not where they asked for it.
      redirect: 'error',
      signal: AbortSignal.timeout(PATIENCE),
    }).catch(() => {
      throw new Error('nobody answered');
    });
    if (!answer.ok) throw new Error(`the answer was ${answer.status}`);
  };
}

export interface Alerts {
  /** Says it, unless it said the same kind of thing a while ago. */
  readonly tell: (kind: string, text: string) => Promise<boolean>;
  /** Says it now, and tries more than once: there is no next look to say it in. */
  readonly insist: (text: string) => Promise<boolean>;
}

/** Both answer whether there is nothing left to say. A failure goes to `say` and stops nothing. */
export function alertsWith(
  tell: Tell | undefined,
  say: (line: string) => void,
  now: () => number = Date.now,
): Alerts {
  const told = new Map<string, number>();
  const attempt = async (text: string): Promise<boolean> => {
    try {
      await tell?.(text);
      return true;
    } catch (error) {
      say(`Could not send an alert: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  };
  return {
    tell: async (kind, text) => {
      const last = told.get(kind);
      if (last !== undefined && now() - last < AGAIN) return true;
      const arrived = await attempt(text);
      if (arrived) told.set(kind, now());
      return arrived;
    },
    insist: async (text) => (await attempt(text)) || (await attempt(text)) || attempt(text),
  };
}
