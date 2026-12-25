import { setTimeout as sleep } from 'node:timers/promises';

/** The server answered with an error of its own, not with one from a contract. */
export class RpcError extends Error {
  override readonly name = 'RpcError';
}

/** What a public server answers when too many people simulate at once. */
const QUEUE_FULL = -32004;
const TOO_MANY_REQUESTS = 429;
const UNAVAILABLE = 503;

/** Failures reach us as the server's plain JSON or as an HTTP error, depending on who refused. */
interface Failure {
  readonly code?: unknown;
  readonly message?: unknown;
  readonly response?: { readonly status?: unknown };
}

/**
 * Sends requests a few at a time, and waits longer after each one that the server is too busy to
 * take. Public servers turn away whoever does neither.
 */
export function requestQueue({ atOnce = 4, attempts = 6, firstWait = 250 } = {}) {
  let running = 0;
  const waiting: (() => void)[] = [];

  return async <T>(request: () => Promise<T>): Promise<T> => {
    if (running === atOnce) await new Promise<void>((resolve) => waiting.push(resolve));
    else running++;
    try {
      for (let attempt = 1; ; attempt++) {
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
  const { code, response } = error as Failure;
  return (
    code === QUEUE_FULL ||
    response?.status === TOO_MANY_REQUESTS ||
    response?.status === UNAVAILABLE
  );
}

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  return new RpcError(`the server refused: ${String((error as Failure).message)}`);
}
