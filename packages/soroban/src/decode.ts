import { Address, scValToBigInt, xdr } from '@stellar/stellar-sdk';

/** Turns a contract value into a typed one, or throws a {@link DecodeError}. */
export type Decoder<T> = (value: xdr.ScVal) => T;

/** A contract answered with a shape that its adapter does not expect. */
export class DecodeError extends Error {
  override readonly name = 'DecodeError';
}

const mismatch = (expected: string, value: xdr.ScVal) =>
  new DecodeError(`expected ${expected}, got ${value.type}`);

/** Adds where in the value a nested failure happened. */
function within<T>(path: string, decode: () => T): T {
  try {
    return decode();
  } catch (error) {
    if (error instanceof DecodeError) throw new DecodeError(`${path}: ${error.message}`);
    throw error;
  }
}

export const bool: Decoder<boolean> = (value) => {
  if (value.type !== 'scvBool') throw mismatch('bool', value);
  return value.b;
};

export const u32: Decoder<number> = (value) => {
  if (value.type !== 'scvU32') throw mismatch('u32', value);
  return value.u32;
};

export const u64: Decoder<bigint> = (value) => {
  if (value.type !== 'scvU64') throw mismatch('u64', value);
  return value.u64;
};

export const i128: Decoder<bigint> = (value) => {
  if (value.type !== 'scvI128') throw mismatch('i128', value);
  return scValToBigInt(value);
};

/** An account (`G...`) or contract (`C...`) address. */
export const address: Decoder<string> = (value) => {
  if (value.type !== 'scvAddress') throw mismatch('address', value);
  return Address.fromScVal(value).toString();
};

export const string: Decoder<string> = (value) => {
  if (value.type !== 'scvString') throw mismatch('string', value);
  return value.str.toString();
};

/** A Rust `Option`: `None` arrives as void. */
export const option =
  <T>(some: Decoder<T>): Decoder<T | null> =>
  (value) =>
    value.type === 'scvVoid' ? null : some(value);

export const vec =
  <T>(item: Decoder<T>): Decoder<T[]> =>
  (value) => {
    if (value.type !== 'scvVec') throw mismatch('vec', value);
    return (value.vec ?? []).map((entry, index) => within(`[${index}]`, () => item(entry)));
  };

/** A Rust tuple of two, which arrives as a vec. */
export const pair =
  <A, B>(first: Decoder<A>, second: Decoder<B>): Decoder<[A, B]> =>
  (value) => {
    if (value.type !== 'scvVec') throw mismatch('tuple', value);
    const [a, b, ...rest] = value.vec ?? [];
    if (!a || !b || rest.length > 0) throw new DecodeError('expected a tuple of 2');
    return [within('.0', () => first(a)), within('.1', () => second(b))];
  };

/** Entries and not an object, because Soroban map keys can be structs. */
export const map =
  <K, V>(key: Decoder<K>, item: Decoder<V>): Decoder<[K, V][]> =>
  (value) => {
    if (value.type !== 'scvMap') throw mismatch('map', value);
    return (value.map ?? []).map((entry, index) =>
      within(`{${index}}`, () => [key(entry.key), item(entry.val)]),
    );
  };

/** A Rust struct, which arrives as a map keyed by symbols. Fields not listed are ignored. */
export const struct =
  <T extends object>(fields: { [K in keyof T]: Decoder<T[K]> }): Decoder<T> =>
  (value) => {
    if (value.type !== 'scvMap') throw mismatch('struct', value);
    const values = new Map(
      (value.map ?? []).map((entry) => [
        entry.key.type === 'scvSymbol' ? entry.key.sym.toString() : '',
        entry.val,
      ]),
    );
    const decoded = Object.entries<Decoder<unknown>>(fields).map(([name, decode]) => {
      const field = values.get(name);
      if (!field) throw new DecodeError(`missing field ${name}`);
      return [name, within(name, () => decode(field))];
    });
    return Object.fromEntries(decoded) as T;
  };
