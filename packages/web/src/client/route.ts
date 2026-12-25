import { parseQuery, queryText } from '../shared/query.ts';

/** Whose loans: `example`, or what {@link parseQuery} accepts. */
export type Subject = string;
export const EXAMPLE: Subject = 'example';

export type Route =
  | { readonly page: 'home' }
  | { readonly page: 'method' }
  | { readonly page: 'overview'; readonly of: Subject }
  | { readonly page: 'scenario'; readonly of: Subject }
  | { readonly page: 'loan'; readonly of: Subject; readonly loan: string };

/**
 * Pages live behind the `#`, which browsers do not send to a server. So the address that somebody
 * looks up stays out of the logs of whoever hosts the page.
 */
export function parseRoute(hash: string): Route {
  const [first = '', ...rest] = hash.replace(/^#?\/?/, '').split('/');
  if (first === 'method') return { page: 'method' };
  const typed = first === 'at' ? parseQuery(rest.shift() ?? '') : null;
  const of = first === EXAMPLE ? EXAMPLE : typed && queryText(typed);
  if (of === null) return { page: 'home' };
  const [part] = rest;
  if (part === undefined || part === '') return { page: 'overview', of };
  return part === 'scenario' ? { page: 'scenario', of } : { page: 'loan', of, loan: part };
}

export function hrefOf(route: Route): string {
  if (route.page === 'home') return '#/';
  if (route.page === 'method') return '#/method';
  const base = route.of === EXAMPLE ? '#/example' : `#/at/${route.of}`;
  if (route.page === 'overview') return base;
  return `${base}/${route.page === 'scenario' ? 'scenario' : route.loan}`;
}

/** Whose loans a page is about, if any. */
export const subjectOf = (route: Route): Subject | null => ('of' in route ? route.of : null);
