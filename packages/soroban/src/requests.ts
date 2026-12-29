import { setTimeout as sleep } from 'node:timers/promises';

/** The server answered with an error of its own, not with one from a contract. */
export class RpcError extends Error {
  override readonly name = 'RpcError';
}

const TOO_MANY_REQUESTS = 429;

/** Failures reach us as the server's plain JSON or as an HTTP error, depending on who refused. */
interface Failure {
  readonly isAxiosError?: unknown;
  readonly message?: unknown;
  readonly response?: { readonly status?: unknown };
}

export interface RequestLimits {
  /** Requests in flight. */
  readonly atOnce?: number | undefined;
  /** Requests started per second. */
  readonly perSecond?: number | undefined;
  /** Tries of one request, counting the first. */
  readonly attempts?: number;
  /** Milliseconds to wait after the first refusal. Each later wait is twice as long. */
  readonly firstWait?: number;
  /** Called with the milliseconds that each try took, and whether it is worth another. */
  readonly onTry?: ((took: number, busy: boolean) => void) | undefined;
}

/**
 * Sends requests a few at a time and no faster than `perSecond`, and waits longer after each one
 * that the server is too busy to take. Public servers turn away whoever does not. A request whose
 * signal aborts before its turn is dropped.
 */
export function requestQueue({
  atOnce = 4,
  perSecond = Infinity,
  attempts = 6,
  firstWait = 250,
  onTry,
}: RequestLimits = {}) {
  let running = 0;
  const waiting: (() => void)[] = [];

  let nextStart = 0;
  const pace = async () => {
    const now = Date.now();
    const start = Math.max(now, nextStart);
    nextStart = start + 1000 / perSecond;
    if (start > now) await sleep(start - now);
  };

  return async <T>(request: () => Promise<T>, signal?: AbortSignal): Promise<T> => {
    if (running === atOnce) await new Promise<void>((resolve) => waiting.push(resolve));
    else running++;
    try {
      for (let attempt = 1; ; attempt++) {
        signal?.throwIfAborted();
        await pace();
        const begin = performance.now();
        try {
          const answer = await request();
          onTry?.(performance.now() - begin, false);
          return answer;
        } catch (error) {
          onTry?.(performance.now() - begin, isPassing(error));
          if (!isPassing(error) || attempt === attempts) throw toError(error);
          await sleep(firstWait * 2 ** (attempt - 1));
        }
      }
    } finally {
      // The next in line takes this place, so `running` stays as it is. It starts a moment later,
      // because whoever hears of a failure may want to call it off.
      const next = waiting.shift();
      if (next) setImmediate(next);
      else running--;
    }
  };
}

/** Whether asking again could help: the server is busy, or we did not get to it. */
function isPassing(error: unknown): boolean {
  const { isAxiosError, message, response } = error as Failure;
  const status = Number(response?.status);
  return (
    status === TOO_MANY_REQUESTS ||
    // What stands in front of a server says that it is down with several of these.
    status >= 500 ||
    // The connection broke before there was an answer.
    (isAxiosError === true && !response) ||
    // The server has a code for each of its limits, but ends every one of them with this.
    String(message).endsWith('retry later')
  );
}

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  return new RpcError(`the server refused: ${String((error as Failure).message)}`);
}
