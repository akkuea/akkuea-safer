import { afterEach, describe, expect, test } from 'bun:test';
import { Keypair } from '@stellar/stellar-sdk';
import { addressOf, practiceSigner, varialSigner, WalletError } from '../src/client/wallet.ts';

const TESTNET = 'Test SDF Network ; September 2015';
const kept = new Map<string, unknown>();

/** As much of a browser's storage as a key needs. */
function pretendStorage() {
  const done = <T>(result: T) => {
    const request = { result, onsuccess: null as (() => void) | null };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  };
  const store = {
    get: (name: string) => done(kept.get(name)),
    put: (value: unknown, name: string) => {
      kept.set(name, value);
      return done(name);
    },
  };
  const database = {
    transaction: () => ({ objectStore: () => store }),
    createObjectStore: () => store,
  };
  return {
    open: () => {
      const request = { ...done(database), onupgradeneeded: null as (() => void) | null };
      queueMicrotask(() => {
        request.onupgradeneeded?.();
        (request as { onsuccess: (() => void) | null }).onsuccess?.();
      });
      return request;
    },
  };
}

const world = globalThis as Record<string, unknown>;
const before = { ...world };
afterEach(() => {
  for (const name of [
    'indexedDB',
    'window',
    'location',
    'postMessage',
    'addEventListener',
    'removeEventListener',
  ]) {
    if (name in before) world[name] = before[name];
    else Reflect.deleteProperty(world, name);
  }
});

test('writes an address as Stellar does', () => {
  for (let time = 0; time < 20; time++) {
    const key = Keypair.random();
    expect(addressOf(key.rawPublicKey())).toBe(key.publicKey());
  }
});

test('makes a key once, keeps it, and signs with it', async () => {
  world['indexedDB'] = pretendStorage();
  const signer = await practiceSigner();
  const payload = Buffer.alloc(32, 7);
  const what = { xdr: 'AAAA', payload: payload.toString('base64') };
  const { xdr, signature } = await signer.transaction(what);
  const key = Keypair.fromPublicKey(signer.address);
  expect(xdr).toBe('AAAA');
  expect(key.verify(payload, Buffer.from(signature ?? '', 'base64'))).toBe(true);
  expect(await signer.authorization(what)).toBe(signature ?? '');
  expect((await practiceSigner()).address).toBe(signer.address);
  // Nobody can take it out, not even the page.
  const { privateKey } = kept.get('practice') as CryptoKeyPair;
  expect(await crypto.subtle.exportKey('pkcs8', privateKey).catch(() => 'refused')).toBe('refused');
});

test('says when the browser cannot keep a key', async () => {
  const error: unknown = await practiceSigner().catch((problem: unknown) => problem);
  expect((error as WalletError).problem).toBe('no-keys');
});

describe('Varial', () => {
  /** Stands in for the extension, with the messages that its own library sends and hears. */
  function pretendExtension(answers: Record<string, object>) {
    const listeners = new Set<(event: unknown) => void>();
    const window = {};
    Object.assign(world, {
      window,
      location: { origin: 'http://safer.test' },
      addEventListener: (_: string, listener: (event: unknown) => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: (event: unknown) => void) =>
        listeners.delete(listener),
      postMessage: (data: { type: string; messageId: number }) => {
        const answer = answers[data.type];
        if (!answer) return;
        const reply = { source: 'FREIGHTER_EXTERNAL_MSG_RESPONSE', messagedId: data.messageId };
        queueMicrotask(() => {
          for (const listener of listeners) {
            listener({ source: {}, data: { ...reply, apiError: 'another window' } });
            listener({ source: window, data: { ...reply, ...answer } });
          }
        });
      },
    });
  }
  const onTestnet = {
    REQUEST_CONNECTION_STATUS: { isConnected: true },
    REQUEST_ACCESS: { publicKey: 'GABC' },
    REQUEST_NETWORK_DETAILS: { networkDetails: { networkPassphrase: TESTNET } },
  };
  const what = { xdr: 'AAAA', payload: 'AAAA' };
  const problemOf = (error: unknown) => (error as WalletError).problem;

  test('signs with what the person approves', async () => {
    pretendExtension({
      ...onTestnet,
      SUBMIT_TRANSACTION: { signedTransaction: 'BBBB' },
      SUBMIT_AUTH_ENTRY: { signedAuthEntry: 'CCCC' },
    });
    const signer = await varialSigner();
    expect(signer.address).toBe('GABC');
    expect(await signer.transaction(what)).toEqual({ xdr: 'BBBB', signature: null });
    expect(await signer.authorization(what)).toBe('CCCC');
  });

  test('says when the person refuses, or approves nothing', async () => {
    pretendExtension({
      ...onTestnet,
      SUBMIT_TRANSACTION: { apiError: { code: -4 } },
      SUBMIT_AUTH_ENTRY: {},
    });
    const signer = await varialSigner();
    expect(await signer.transaction(what).catch(problemOf)).toBe('rejected');
    expect(await signer.authorization(what).catch(problemOf)).toBe('rejected');
    pretendExtension({ ...onTestnet, REQUEST_ACCESS: { publicKey: '' } });
    expect(await varialSigner().catch(problemOf)).toBe('rejected');
  });

  test('works on testnet only', async () => {
    const main = {
      networkDetails: { networkPassphrase: 'Public Global Stellar Network ; September 2015' },
    };
    pretendExtension({ ...onTestnet, REQUEST_NETWORK_DETAILS: main });
    expect(await varialSigner().catch(problemOf)).toBe('wrong-network');
  });

  test('says when nobody answers', async () => {
    pretendExtension({});
    expect(await varialSigner().catch(problemOf)).toBe('no-varial');
  });
});
