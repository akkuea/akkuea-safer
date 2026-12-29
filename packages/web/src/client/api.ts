import type { Failure, Lookup } from '../shared/loans.ts';
import type { ActFailure, AnswerTo, Ask } from '../shared/testnet.ts';
import type { Check, CheckAsk, Rehearsed, RehearseAsk } from '../shared/check.ts';
import { parse, stringify } from '../shared/json.ts';
import { splitSubject, type Subject } from './route.ts';

/** Why the server has no answer. */
export class LookupError extends Error {
  override readonly name = 'LookupError';
  readonly failure: Failure;

  constructor(failure: Failure) {
    super(failure);
    this.failure = failure;
  }
}

/** Why nothing was done on testnet, with what the network said about it. */
export class ActError extends Error {
  override readonly name = 'ActError';
  readonly failure: ActFailure;
  readonly reason: string | undefined;

  constructor(failure: ActFailure, reason?: string) {
    super(reason ?? failure);
    this.failure = failure;
    this.reason = reason;
  }
}

const FAILURES: readonly Failure[] = ['invalid', 'busy', 'unreachable'];
const failureIn = (error: unknown): Failure =>
  FAILURES.find((failure) => failure === error) ?? 'unreachable';

async function post(path: string, body: string) {
  const response = await fetch(path, { method: 'POST', body }).catch(() => null);
  const answer = await response
    ?.text()
    .then(parse)
    .catch(() => null);
  return { ok: response?.ok === true && Boolean(answer), answer };
}

/** Asks the server for the loans of an address or account. Throws a {@link LookupError}. */
export async function fetchLoans(of: Subject): Promise<Lookup> {
  const { testnet, query } = splitSubject(of);
  const { ok, answer } = await post(testnet ? '/api/testnet/loans' : '/api/loans', query);
  if (ok) return answer as Lookup;
  throw new LookupError(failureIn((answer as { error?: unknown } | null | undefined)?.error));
}

/** Asks the contract of a loan what it says, next to what we say. Throws a {@link LookupError}. */
export const checkLoan = (what: CheckAsk): Promise<Check> => askContract<Check>('/api/check', what);

/** Asks a contract what it would say to a payment, without a signature. Throws a {@link LookupError}. */
export const rehearse = (what: RehearseAsk): Promise<Rehearsed> =>
  askContract<Rehearsed>('/api/rehearse', what);

async function askContract<T>(path: string, what: CheckAsk): Promise<T> {
  const { ok, answer } = await post(path, stringify(what));
  if (ok) return answer as T;
  throw new LookupError(failureIn((answer as { error?: unknown } | null | undefined)?.error));
}

/** Asks the server to do something on testnet. Throws an {@link ActError}. */
export async function ask<A extends Ask>(what: A): Promise<AnswerTo<A>> {
  const { ok, answer } = await post('/api/act', stringify(what));
  if (ok) return answer as AnswerTo<A>;
  const { error, reason } = (answer ?? {}) as { error?: unknown; reason?: string };
  throw new ActError(error === 'refused' ? 'refused' : failureIn(error), reason);
}
