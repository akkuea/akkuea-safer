import type { Protocol } from '../shared/testnet.ts';
import { parseQuery, queryText } from '../shared/query.ts';

/**
 * Whose loans: `example`, or what {@link parseQuery} accepts, with `testnet/` before it for the loans of
 * testnet.
 */
export type Subject = string;
export const EXAMPLE: Subject = 'example';

const TESTNET = 'testnet/';
export const onTestnet = (query: string): Subject => `${TESTNET}${query}`;
export const splitSubject = (of: Subject): { testnet: boolean; query: string } =>
  of.startsWith(TESTNET)
    ? { testnet: true, query: of.slice(TESTNET.length) }
    : { testnet: false, query: of };

export type Route =
  /** What Safer is, for whoever has never seen it. */
  | { readonly page: 'home' }
  | { readonly page: 'method' }
  /** Where the app starts: whose loan to look at. */
  | { readonly page: 'app' }
  /** A whole rescue on testnet, with one press. */
  | { readonly page: 'demo' }
  /** The same, one step at a time, and maybe with the health of a real loan. */
  | { readonly page: 'practice'; readonly like?: Copied }
  /** One safety net, for whoever watches it. */
  | {
      readonly page: 'net';
      readonly net: string;
      /** The one of its second step. */ readonly then?: string;
    }
  /** The tower of one loan of an address, or of the one that is nearest to liquidation. */
  | { readonly page: 'tower'; readonly of: Subject; readonly loan?: string }
  | { readonly page: 'overview'; readonly of: Subject }
  | { readonly page: 'scenario'; readonly of: Subject }
  | { readonly page: 'loan'; readonly of: Subject; readonly loan: string };

/** What a practice loan takes from a real one. Its health is written like `1.23`. */
export interface Copied {
  readonly protocol: Protocol;
  readonly health: string;
}

/** Pages that are only a word. */
const WORDS = ['method', 'app', 'demo', 'practice'] as const;
const isWord = (page: string): page is (typeof WORDS)[number] =>
  WORDS.some((word) => word === page);

/**
 * Pages live behind the `#`, which browsers do not send to a server. So the address that somebody
 * looks up stays out of the logs of whoever hosts the page.
 */
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#?\/?/, '').split('/');
  const testnet = parts[0] === 'testnet';
  const [first = '', ...rest] = testnet ? parts.slice(1) : parts;
  if (first === 'practice' && rest.length > 0) {
    const [protocol, health = ''] = rest;
    const isKnown = protocol === 'xoxno' || protocol === 'blend';
    const [, whole = '', cents = ''] = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(health) ?? [];
    if (isKnown && whole !== '') {
      const like = { protocol, health: `${whole}.${cents.padEnd(2, '0')}` } as const;
      return { page: 'practice', like };
    }
  }
  if (isWord(first)) return { page: first };
  if (first === 'net' && rest[0]) {
    return { page: 'net', net: rest[0], ...(rest[1] && { then: rest[1] }) };
  }
  const typed = first === 'at' ? parseQuery(rest.shift() ?? '') : null;
  const found = typed && (testnet ? onTestnet(queryText(typed)) : queryText(typed));
  const of = first === EXAMPLE ? EXAMPLE : found;
  if (of === null) return { page: 'home' };
  const [part, loan] = rest;
  if (part === undefined || part === '') return { page: 'overview', of };
  if (part === 'tower') return { page: 'tower', of, ...(loan && { loan }) };
  return part === 'scenario' ? { page: 'scenario', of } : { page: 'loan', of, loan: part };
}

export function hrefOf(route: Route): string {
  if (route.page === 'home') return '#/';
  if (route.page === 'net') return `#/net/${route.net}${route.then ? `/${route.then}` : ''}`;
  if (route.page === 'practice' && route.like) {
    return `#/practice/${route.like.protocol}/${route.like.health}`;
  }
  if (!('of' in route)) return `#/${route.page}`;
  const { testnet, query } = splitSubject(route.of);
  const base = route.of === EXAMPLE ? '#/example' : `#/${testnet ? TESTNET : ''}at/${query}`;
  if (route.page === 'overview') return base;
  if (route.page === 'tower') return `${base}/tower${route.loan ? `/${route.loan}` : ''}`;
  return `${base}/${route.page === 'scenario' ? 'scenario' : route.loan}`;
}

/** Whose loans a page is about, if any. */
export const subjectOf = (route: Route): Subject | null => ('of' in route ? route.of : null);
