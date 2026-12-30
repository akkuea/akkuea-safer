import { parse, stringify } from '../shared/json.ts';
import { parseQuery, queryText } from '../shared/query.ts';
import type { ActFailure } from '../shared/testnet.ts';
import { InvalidAsk, isAddress } from './asks.ts';
import type { Checker, Rehearser } from './check.ts';
import { RefusedAsk, type Desk } from './desk.ts';
import type { Reader } from '@akkuea/safer';

export interface Asset {
  readonly body: Blob;
  /** Its name changes with its content, so a browser can keep it. */
  readonly hashed: boolean;
}

export interface AppOptions {
  readonly read: Reader;
  /** The loans of testnet, and everything that signs there. Without it, nothing signs. */
  readonly testnet?: { readonly read: Reader; readonly act: Desk };
  /** Compares a loan with its contract when somebody asks to see it. */
  readonly check?: Checker;
  /** Asks a contract what it would say to a payment, without a signature. */
  readonly rehearse?: Rehearser;
  /** The pages and what they load, by path. */
  readonly assets: ReadonlyMap<string, Asset>;
  /** Lookups to answer at once. The rest are told to come back. */
  readonly most?: number;
  /** Milliseconds to wait for the network. */
  readonly patience?: number;
  /** Milliseconds to give the same answer to the same question. */
  readonly keep?: number;
  /** Told what went wrong, and never about whom. */
  readonly onError?: (error: unknown) => void;
}

/** The page loads nothing from anywhere else, and nobody can put it in a frame. */
export const HEADERS = {
  'content-security-policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    // Widths and positions that follow a number.
    "style-src-attr 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'cross-origin-opener-policy': 'same-origin',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
};

/** Where the pages ask. */
const LOANS = '/api/loans';
const TESTNET_LOANS = '/api/testnet/loans';
const ACT = '/api/act';
const CHECK = '/api/check';
const REHEARSE = '/api/rehearse';
export const QUESTIONS: readonly string[] = [LOANS, CHECK, REHEARSE, TESTNET_LOANS, ACT];

const STATUS: Record<ActFailure, number> = {
  invalid: 400,
  refused: 422,
  busy: 503,
  unreachable: 502,
};

/** More than any question about loans takes. */
const LONGEST_QUERY = 200;
/** More than any signed transaction takes. */
export const LONGEST_BODY = 32 * 1024;

/** Answers requests for the pages, for the loans of an address, and for what to sign on testnet. */
export function createApp(options: AppOptions): (request: Request) => Promise<Response> {
  const {
    read,
    check,
    rehearse,
    testnet,
    assets,
    most = 20,
    patience = 45_000,
    keep = 5_000,
    onError,
  } = options;
  let working = 0;

  /** Works for a visitor, unless too many others wait already. */
  const start = <T>(work: () => Promise<T>): Promise<T> => {
    working++;
    return work().finally(() => {
      working--;
    });
  };

  const respond = async (work: Promise<unknown>): Promise<Response> => {
    try {
      return json(String(await within(patience, work)));
    } catch (error) {
      if (error instanceof InvalidAsk) return fail('invalid');
      if (error instanceof RefusedAsk) return fail('refused', error.message);
      onError?.(error);
      return fail('unreachable');
    }
  };

  /** People reload, and several tabs can ask the same. They share one read of the network. */
  const lookUps = (from: Reader, lifetime: number) => {
    const answers = new Map<string, Promise<string>>();
    return async (text: string): Promise<Response> => {
      const query = text.length > LONGEST_QUERY ? null : parseQuery(text);
      if (!query || (query.kind === 'address' && !isAddress(query.address))) return fail('invalid');
      const key = queryText(query);
      const shared = answers.get(key);
      if (shared) return respond(shared);
      if (working >= most) return fail('busy');
      const fresh = start(() => from(query).then(stringify));
      answers.set(key, fresh);
      const forget = () => answers.delete(key);
      void fresh.then(() => setTimeout(forget, lifetime), forget);
      return respond(fresh);
    };
  };

  const doing =
    (work: (ask: unknown) => Promise<unknown>) =>
    async (text: string): Promise<Response> => {
      const ask = text.length > LONGEST_BODY ? undefined : parseJson(text);
      if (ask === undefined) return fail('invalid');
      if (working >= most) return fail('busy');
      return respond(start(() => work(ask).then(stringify)));
    };

  // Whoever just paid wants to see it, so nobody gets an earlier answer on testnet.
  const questions = new Map([
    [LOANS, lookUps(read, keep)],
    ...(check ? [[CHECK, doing(check)] as const] : []),
    ...(rehearse ? [[REHEARSE, doing(rehearse)] as const] : []),
    ...(testnet
      ? ([
          [TESTNET_LOANS, lookUps(testnet.read, 0)],
          [ACT, doing(testnet.act)],
        ] as const)
      : []),
  ]);

  return async (request) => {
    const { pathname } = new URL(request.url);
    const answer = questions.get(pathname);
    if (answer) {
      // In the body and not in the address, which servers and proxies write to their logs.
      return request.method === 'POST'
        ? answer(await request.text())
        : new Response(null, { status: 405, headers: { ...HEADERS, allow: 'POST' } });
    }
    const asset = assets.get(pathname);
    if (!asset || (request.method !== 'GET' && request.method !== 'HEAD')) {
      return new Response('Not found', { status: 404, headers: HEADERS });
    }
    return new Response(asset.body, {
      headers: {
        ...HEADERS,
        'content-type': asset.body.type,
        'cache-control': asset.hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
      },
    });
  };
}

const json = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: { ...HEADERS, 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const fail = (error: ActFailure, reason?: string) =>
  json(JSON.stringify({ error, reason }), STATUS[error]);

function parseJson(text: string): unknown {
  try {
    return parse(text);
  } catch {
    return undefined;
  }
}

async function within<T>(milliseconds: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`no answer in ${milliseconds} ms`));
    }, milliseconds);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}
