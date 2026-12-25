import type { Failure, Lookup } from '../shared/loans.ts';
import { parse } from '../shared/json.ts';

/** Why the server has no answer. */
export class LookupError extends Error {
  override readonly name = 'LookupError';
  readonly failure: Failure;

  constructor(failure: Failure) {
    super(failure);
    this.failure = failure;
  }
}

const FAILURES: readonly Failure[] = ['invalid', 'busy', 'unreachable'];

/** Asks the server for the loans of an address or account. Throws a {@link LookupError}. */
export async function fetchLoans(query: string): Promise<Lookup> {
  const response = await fetch('/api/loans', { method: 'POST', body: query }).catch(() => {
    throw new LookupError('unreachable');
  });
  const answer = await response.text().then(parse, () => null);
  if (response.ok && answer !== null) return answer as Lookup;
  const { error } = (answer ?? {}) as { error?: unknown };
  throw new LookupError(FAILURES.find((failure) => failure === error) ?? 'unreachable');
}
