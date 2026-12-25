/** JSON that keeps `bigint`, which travels as `{ "$wad": "123" }`. */
export const stringify = (value: unknown): string =>
  JSON.stringify(value, (_, item: unknown) =>
    typeof item === 'bigint' ? { $wad: item.toString() } : item,
  );

export const parse = (text: string): unknown =>
  JSON.parse(text, (_, item: unknown) =>
    item !== null && typeof item === 'object' && '$wad' in item ? BigInt(String(item.$wad)) : item,
  );
