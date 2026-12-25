import { expect, test } from 'bun:test';
import { xdr } from '@stellar/stellar-sdk';
import { decode, encode } from '../src/index.ts';

const CONTRACT = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';

test('what is encoded decodes to the same value', () => {
  expect(decode.bool(encode.bool(true))).toBeTrue();
  expect(decode.u32(encode.u32(7))).toBe(7);
  expect(decode.u64(encode.u64(2n ** 64n - 1n))).toBe(2n ** 64n - 1n);
  expect(decode.i128(encode.i128(-(2n ** 100n)))).toBe(-(2n ** 100n));
  expect(decode.string(encode.string('XLM'))).toBe('XLM');
  expect(decode.address(encode.address(CONTRACT))).toBe(CONTRACT);
  expect(decode.vec(decode.u32)(encode.vec([encode.u32(1), encode.u32(2)]))).toEqual([1, 2]);
});

test('sorts the fields of a struct, because the network refuses them in any other order', () => {
  const entry = (name: string, value: number) =>
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val: encode.u32(value) });
  expect(encode.struct({ b: encode.u32(2), a: encode.u32(1) })).toEqual(
    xdr.ScVal.scvMap([entry('a', 1), entry('b', 2)]),
  );
});

test('writes an enum variant as its name followed by its value', () => {
  expect(encode.variant('Stellar', encode.u32(1))).toEqual(
    xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Stellar'), encode.u32(1)]),
  );
});
