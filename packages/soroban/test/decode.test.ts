import { describe, expect, test } from 'bun:test';
import { Address, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { decode, DecodeError, type Decoder } from '../src/index.ts';

const CONTRACT = 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF';
const u32 = (value: number) => xdr.ScVal.scvU32(value);
const i128 = (value: bigint) => nativeToScVal(value, { type: 'i128' });
const structure = (fields: Record<string, xdr.ScVal>) =>
  xdr.ScVal.scvMap(
    Object.entries(fields).map(
      ([key, val]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val }),
    ),
  );

test('scalars keep their full precision', () => {
  const large = 2n ** 127n - 1n;
  expect(decode.i128(i128(large))).toBe(large);
  expect(decode.i128(i128(-large))).toBe(-large);
  expect(decode.u64(nativeToScVal(2n ** 64n - 1n, { type: 'u64' }))).toBe(2n ** 64n - 1n);
  expect(decode.u32(u32(7))).toBe(7);
  expect(decode.bool(xdr.ScVal.scvBool(true))).toBe(true);
  expect(decode.string(xdr.ScVal.scvString('XLM'))).toBe('XLM');
  expect(decode.address(new Address(CONTRACT).toScVal())).toBe(CONTRACT);
});

test('option reads None as null', () => {
  const maybe = decode.option(decode.u32);
  expect(maybe(xdr.ScVal.scvVoid())).toBeNull();
  expect(maybe(u32(1))).toBe(1);
});

test('map accepts structs as keys', () => {
  const key = decode.struct({ hub_id: decode.u32 });
  const value = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({ key: structure({ hub_id: u32(1) }), val: i128(5n) }),
    new xdr.ScMapEntry({ key: structure({ hub_id: u32(2) }), val: i128(6n) }),
  ]);
  expect(decode.map(key, decode.i128)(value)).toEqual([
    [{ hub_id: 1 }, 5n],
    [{ hub_id: 2 }, 6n],
  ]);
});

test('pair reads a tuple', () => {
  const tuple = decode.pair(decode.u32, decode.i128);
  expect(tuple(xdr.ScVal.scvVec([u32(1), i128(2n)]))).toEqual([1, 2n]);
  expect(() => tuple(xdr.ScVal.scvVec([u32(1)]))).toThrow(DecodeError);
});

describe('a mismatch', () => {
  test('says where it is', () => {
    const decoder = decode.struct({ config: decode.struct({ rates: decode.vec(decode.i128) }) });
    const value = structure({
      config: structure({ rates: xdr.ScVal.scvVec([i128(1n), u32(2)]) }),
    });
    expect(() => decoder(value)).toThrow('config: rates: [1]: expected i128, got scvU32');
  });

  test('names a missing field', () => {
    expect(() => decode.struct({ price: decode.i128 })(structure({}))).toThrow(
      'missing field price',
    );
  });

  const cases: [string, Decoder<unknown>][] = [
    ['bool', decode.bool],
    ['u32', decode.u32],
    ['u64', decode.u64],
    ['i128', decode.i128],
    ['address', decode.address],
    ['string', decode.string],
    ['vec', decode.vec(decode.u32)],
    ['tuple', decode.pair(decode.u32, decode.u32)],
    ['map', decode.map(decode.u32, decode.u32)],
    ['struct', decode.struct({ a: decode.u32 })],
  ];
  test.each(cases)('is refused by %s', (name, decoder) => {
    expect(() => decoder(xdr.ScVal.scvVoid())).toThrow(`expected ${name}, got scvVoid`);
  });
});
