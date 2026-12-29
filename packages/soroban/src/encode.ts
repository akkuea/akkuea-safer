import { Address, nativeToScVal, xdr } from '@stellar/stellar-sdk';

export const bool = (value: boolean): xdr.ScVal => xdr.ScVal.scvBool(value);

export const u32 = (value: number): xdr.ScVal => xdr.ScVal.scvU32(value);

export const u64 = (value: bigint): xdr.ScVal => xdr.ScVal.scvU64(value);

export const i128 = (value: bigint): xdr.ScVal => nativeToScVal(value, { type: 'i128' });

export const address = (value: string): xdr.ScVal => new Address(value).toScVal();

export const vec = (items: xdr.ScVal[]): xdr.ScVal => xdr.ScVal.scvVec(items);

export const string = (value: string): xdr.ScVal => xdr.ScVal.scvString(value);

export const symbol = (value: string): xdr.ScVal => xdr.ScVal.scvSymbol(value);

/** A Rust enum variant with fields, such as `Asset::Stellar(address)`. */
export const variant = (name: string, ...fields: xdr.ScVal[]): xdr.ScVal =>
  vec([symbol(name), ...fields]);

/** A Rust struct. The host only accepts its fields sorted by name. */
export const struct = (fields: Record<string, xdr.ScVal>): xdr.ScVal =>
  xdr.ScVal.scvMap(
    Object.entries(fields)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, val]) => new xdr.ScMapEntry({ key: symbol(name), val })),
  );

/** What a contract takes for an option that is left out. */
export const nothing: xdr.ScVal = xdr.ScVal.scvVoid();
