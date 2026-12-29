/**
 * Two ways to sign on testnet: a key that this browser makes and keeps, and the Varial extension. Neither
 * shows its key to the page, and nothing here can sign for mainnet.
 */

const TESTNET = 'Test SDF Network ; September 2015';

export interface Signer {
  readonly kind: 'practice' | 'varial';
  readonly address: string;
  /** Signs a transaction. An answer without `signature` is the whole transaction, signed. */
  readonly transaction: (what: {
    xdr: string;
    payload: string;
  }) => Promise<{ xdr: string; signature: string | null }>;
  /** Signs an authorization, and answers the bare signature in base64. */
  readonly authorization: (what: { xdr: string; payload: string }) => Promise<string>;
}

export type WalletProblem =
  /** This browser cannot make the kind of key that Stellar uses, or cannot keep it. */
  | 'no-keys'
  /** Varial did not answer. It is not installed, or it is off for this page. */
  | 'no-varial'
  | 'wrong-network'
  | 'rejected';

export class WalletError extends Error {
  override readonly name = 'WalletError';
  readonly problem: WalletProblem;

  constructor(problem: WalletProblem, options?: ErrorOptions) {
    super(problem, options);
    this.problem = problem;
  }
}

// ---------- a key of this browser ----------

const toBase64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes as ArrayBuffer)));
const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** What makes an address start with G. */
const ACCOUNT = 6 << 3;

/** Writes a public key as Stellar does: a type, the key and a checksum, five bits to a letter. */
export function addressOf(key: Uint8Array): string {
  const bytes = [ACCOUNT, ...key];
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  bytes.push(crc & 0xff, crc >> 8);
  const bits = bytes.map((byte) => byte.toString(2).padStart(8, '0')).join('');
  return (bits.match(/.{5}/g) ?? []).map((five) => LETTERS[parseInt(five, 2)]).join('');
}

const settled = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('the browser kept nothing'));
    };
  });

async function keyStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const opening = indexedDB.open('safer', 1);
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore('keys');
  };
  return (await settled(opening)).transaction('keys', mode).objectStore('keys');
}

/** The practice key of this browser, made the first time. It cannot be taken out, only used. */
export async function practiceSigner(): Promise<Signer> {
  try {
    const kept = (await settled((await keyStore('readonly')).get('practice'))) as
      CryptoKeyPair | undefined;
    const pair = kept ?? (await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign']));
    if (!('privateKey' in pair)) throw new Error('not a pair of keys');
    if (!kept) await settled((await keyStore('readwrite')).put(pair, 'practice'));
    const address = addressOf(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
    const sign = async (payload: string) =>
      toBase64(await crypto.subtle.sign('Ed25519', pair.privateKey, fromBase64(payload)));
    return {
      kind: 'practice',
      address,
      transaction: async ({ xdr, payload }) => ({ xdr, signature: await sign(payload) }),
      authorization: ({ payload }) => sign(payload),
    };
  } catch (error) {
    throw new WalletError('no-keys', { cause: error });
  }
}

// ---------- Varial, which used to be called Freighter ----------

/** The names that the extension listens to. They kept the old brand. */
const REQUEST = 'FREIGHTER_EXTERNAL_MSG_REQUEST';
const RESPONSE = 'FREIGHTER_EXTERNAL_MSG_RESPONSE';
/** An extension answers at once that it is there. A person takes longer to approve. */
const THERE = 2_000;

interface Reply {
  readonly publicKey?: string;
  readonly networkDetails?: { readonly networkPassphrase?: string };
  readonly signedTransaction?: string;
  readonly signedAuthEntry?: string | null;
  readonly apiError?: unknown;
  readonly error?: unknown;
}

/** Asks the extension, which hears messages of this page and answers with others. */
function askVarial(type: string, more: object = {}, patience?: number): Promise<Reply> {
  const messageId = Date.now() + Math.random();
  return new Promise((resolve, reject) => {
    const stop = () => {
      removeEventListener('message', hear);
      clearTimeout(timer);
    };
    const hear = ({ source, data }: MessageEvent<unknown>) => {
      const reply = (data ?? {}) as Reply & { source?: unknown; messagedId?: unknown };
      // Its answers really do spell it like that.
      if (source !== window || reply.source !== RESPONSE || reply.messagedId !== messageId) return;
      stop();
      if (reply.apiError ?? reply.error) reject(new WalletError('rejected'));
      else resolve(reply);
    };
    const timer =
      patience === undefined
        ? undefined
        : setTimeout(() => {
            stop();
            reject(new WalletError('no-varial'));
          }, patience);
    addEventListener('message', hear);
    postMessage({ source: REQUEST, messageId, type, ...more }, location.origin);
  });
}

/** Asks Varial for an account of testnet. The person approves that, and then every signature. */
export async function varialSigner(): Promise<Signer> {
  await askVarial('REQUEST_CONNECTION_STATUS', {}, THERE);
  const { publicKey: address = '' } = await askVarial('REQUEST_ACCESS');
  if (address === '') throw new WalletError('rejected');
  const { networkDetails } = await askVarial('REQUEST_NETWORK_DETAILS');
  if (networkDetails?.networkPassphrase !== TESTNET) throw new WalletError('wrong-network');
  const who = { networkPassphrase: TESTNET, accountToSign: address };
  return {
    kind: 'varial',
    address,
    transaction: async ({ xdr }) => {
      const { signedTransaction } = await askVarial('SUBMIT_TRANSACTION', {
        transactionXdr: xdr,
        ...who,
      });
      if (!signedTransaction) throw new WalletError('rejected');
      return { xdr: signedTransaction, signature: null };
    },
    authorization: async ({ xdr }) => {
      const { signedAuthEntry } = await askVarial('SUBMIT_AUTH_ENTRY', {
        entryXdr: xdr,
        apiVersion: '4.2.0',
        ...who,
      });
      if (!signedAuthEntry) throw new WalletError('rejected');
      return signedAuthEntry;
    },
  };
}
