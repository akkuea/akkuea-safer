/** What people can look up. */
export type Query =
  | { readonly kind: 'account'; readonly account: string }
  | { readonly kind: 'address'; readonly address: string };

/**
 * Reads what somebody typed: a Stellar address, or the number of a XOXNO account. Only the shape of
 * an address is checked. The server checks the rest.
 */
export function parseQuery(text: string): Query | null {
  const typed = text.trim();
  if (/^#?\d{1,10}$/.test(typed)) {
    return { kind: 'account', account: BigInt(typed.replace('#', '')).toString() };
  }
  const address = typed.toUpperCase();
  return /^[GC][A-Z2-7]{55}$/.test(address) ? { kind: 'address', address } : null;
}

export const queryText = (query: Query) =>
  query.kind === 'account' ? query.account : query.address;
