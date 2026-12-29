import { setTimeout as sleep } from 'node:timers/promises';
import { ContractError, type LedgerInfo, type Transport } from './transport.ts';

/** A server that answers, but stopped following the network. */
export class StaleServerError extends Error {
  override readonly name = 'StaleServerError';
}

export interface FallbackOptions {
  /** Milliseconds to leave a server alone after it fails. Twice as long each time that it repeats. */
  readonly rest?: number;
  readonly longestRest?: number;
  /** How many times to go through all of them before giving up, and the pause in between. */
  readonly rounds?: number;
  readonly pause?: number;
  /** Seconds after which the latest ledger of a server is too old to believe. */
  readonly oldest?: number;
  /** Told which server failed, by its place in the list, and why. */
  readonly onFailure?: ((index: number, error: unknown) => void) | undefined;
}

interface Place {
  readonly index: number;
  readonly transport: Transport;
  /** When it can be asked again, and how many times in a row it failed. */
  restsUntil: number;
  failures: number;
  /** Aborts when it fails, so that calls that still wait for their turn go elsewhere. */
  failed: AbortController;
}

/**
 * Asks the first server, and the next one when that fails: when it is out of reach, too slow, too
 * busy, or behind the network. What a contract refuses is an answer and not a failure.
 *
 * A read can start on one server and end on another. That is safe because every answer says which
 * ledger it is about, a ledger is the same everywhere, and `snapshot` starts over unless all of them
 * agree.
 */
export function withFallback(
  transports: readonly Transport[],
  {
    rest = 10_000,
    longestRest = 5 * 60_000,
    rounds = 3,
    pause = 500,
    oldest = 5 * 60,
    onFailure,
  }: FallbackOptions = {},
): Transport {
  const places = transports.map((transport, index): Place => ({
    index,
    transport,
    restsUntil: 0,
    failures: 0,
    failed: new AbortController(),
  }));

  /** The first that is not resting, or else the one that has rested the most. */
  const choose = (tried: ReadonlySet<Place>): Place | undefined => {
    const left = places.filter((place) => !tried.has(place));
    const now = Date.now();
    return (
      left.find(({ restsUntil }) => restsUntil <= now) ??
      left.sort((a, b) => a.restsUntil - b.restsUntil)[0]
    );
  };

  const setAside = (place: Place, error: unknown) => {
    // The calls that were on their way fail together, and that is one failure.
    if (place.restsUntil > Date.now()) return;
    place.restsUntil = Date.now() + Math.min(rest * 2 ** place.failures, longestRest);
    place.failures++;
    onFailure?.(place.index, error);
    place.failed.abort();
    place.failed = new AbortController();
  };

  const ask = async <T>(
    question: (transport: Transport, signal: AbortSignal) => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> => {
    let last = new Error('no server answered');
    for (let round = 1; ; round++) {
      const tried = new Set<Place>();
      for (let place = choose(tried); place; place = choose(tried)) {
        signal?.throwIfAborted();
        tried.add(place);
        const { failed } = place;
        try {
          const answer = await question(
            place.transport,
            signal ? AbortSignal.any([signal, failed.signal]) : failed.signal,
          );
          if (place.restsUntil <= Date.now()) place.failures = 0;
          return answer;
        } catch (error) {
          if (error instanceof ContractError || signal?.aborted) throw error;
          if (!failed.signal.aborted) {
            last = error instanceof Error ? error : new Error(String(error));
            setAside(place, error);
          }
        }
      }
      if (round === rounds) throw last;
      await sleep(pause * round);
    }
  };

  return {
    latestLedger: () =>
      ask(async (transport): Promise<LedgerInfo> => {
        const ledger = await transport.latestLedger();
        const age = Date.now() / 1000 - ledger.closedAt;
        if (age > oldest) throw new StaleServerError(`its latest ledger is ${age.toFixed()} s old`);
        return ledger;
      }),
    simulate: (call, signal) =>
      ask((transport, either) => transport.simulate(call, either), signal),
  };
}
