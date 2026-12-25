import { StrKey } from '@stellar/stellar-sdk';
import { stringify } from '../shared/json.ts';
import type { Failure } from '../shared/loans.ts';
import { parseQuery, queryText } from '../shared/query.ts';
import type { Reader } from './reader.ts';

export interface Asset {
  readonly body: Blob;
  /** Its name changes with its content, so a browser can keep it. */
  readonly hashed: boolean;
}

export interface AppOptions {
  readonly read: Reader;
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

const STATUS: Record<Failure, number> = { invalid: 400, busy: 503, unreachable: 502 };

/** More than any question takes. */
const LONGEST_BODY = 200;

/** Answers requests for the pages, and for the loans of an address. */
export function createApp(options: AppOptions): (request: Request) => Promise<Response> {
  const { read, assets, most = 20, patience = 45_000, keep = 5_000, onError } = options;
  const answers = new Map<string, Promise<string>>();
  let reading = 0;

  /** People reload, and several tabs can ask the same. They share one read of the network. */
  const answer = (query: NonNullable<ReturnType<typeof parseQuery>>): Promise<string> => {
    const key = queryText(query);
    const shared = answers.get(key);
    if (shared) return shared;
    reading++;
    const fresh = read(query).then(stringify);
    answers.set(key, fresh);
    const forget = () => answers.delete(key);
    void fresh
      .then(() => setTimeout(forget, keep), forget)
      .finally(() => {
        reading--;
      });
    return fresh;
  };

  const loans = async (request: Request): Promise<Response> => {
    const text = await request.text();
    const query = text.length > LONGEST_BODY ? null : parseQuery(text);
    if (!query || (query.kind === 'address' && !isAddress(query.address))) return fail('invalid');
    if (reading >= most && !answers.has(queryText(query))) return fail('busy');
    try {
      return json(await within(patience, answer(query)));
    } catch (error) {
      onError?.(error);
      return fail('unreachable');
    }
  };

  return async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/loans') {
      // In the body and not in the address, which servers and proxies write to their logs.
      return request.method === 'POST'
        ? loans(request)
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

const isAddress = (text: string) =>
  StrKey.isValidEd25519PublicKey(text) || StrKey.isValidContract(text);

const json = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: { ...HEADERS, 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const fail = (error: Failure) => json(JSON.stringify({ error }), STATUS[error]);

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
