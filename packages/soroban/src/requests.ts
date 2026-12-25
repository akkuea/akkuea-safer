import { setTimeout as sleep } from 'node:timers/promises';

/** The server answered with an error of its own, not with one from a contract. */
export class RpcError extends Error {
  override readonly name = 'RpcError';
}

const TOO_MANY_REQUESTS = 429;
const UNAVAILABLE = 503;

/** Failures reach us as the server's plain JSON or as an HTTP error, depending on who refused. */
interface Failure {
  readonly message?: unknown;
  readonly response?: { readonly status?: unknown };
}

/**
 * Sends requests a few at a time and no faster than `perSecond`, and waits longer after each one
 * that the server is too busy to take. Public servers turn away whoever does not.
 */
export function requestQueue({
  atOnce = 4,
  perSecond = Infinity,
  attempts = 6,
  firstWait = 250,
} = {}) {
  let running = 0;
  const waiting: (() => void)[] = [];

  let nextStart = 0;
  const pace = async () => {
    const now = Date.now();
    const start = Math.max(now, nextStart);
    nextStart = start + 1000 / perSecond;
    if (start > now) await sleep(start - now);
  };

  return async <T>(request: () => Promise<T>): Promise<T> => {
    if (running === atOnce) await new Promise<void>((resolve) => waiting.push(resolve));
    else running++;
    try {
      for (let attempt = 1; ; attempt++) {
        await pace();
        try {
          return await request();
        } catch (error) {
          if (!isBusy(error) || attempt === attempts) throw toError(error);
          await sleep(firstWait * 2 ** (attempt - 1));
        }
      }
    } finally {
      // The next in line takes this place, so `running` stays as it is.
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

function isBusy(error: unknown): boolean {
  const { message, response } = error as Failure;
  return (
    response?.status === TOO_MANY_REQUESTS ||
    response?.status === UNAVAILABLE ||
    // The server has a code for each of its limits, but ends every one of them with this.
    String(message).endsWith('retry later')
  );
}

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  return new RpcError(`the server refused: ${String((error as Failure).message)}`);
}
