/** What the examples in the guides take as given, and its type. */
const GIVEN = {
  address: 'string',
  wallet: "import('@akkuea/safer').Wallet",
  loan: "import('@akkuea/safer').ValuedLoan",
  debt: "import('@akkuea/safer').ValuedLoan['position']['debt'][number]",
  nets: "import('@akkuea/safer').Nets",
  net: 'string',
} as const;

/**
 * The TypeScript in a guide, each block as a file of its own that TypeScript can check. What a block uses and
 * does not make itself is declared above it.
 */
export function snippetsOf(guide: string): string[] {
  return [...guide.matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map(([, code = '']) => {
    const given = Object.entries(GIVEN)
      .filter(([name]) => !new RegExp(`const ${name}\\b`).test(code))
      .map(([name, type]) => `declare const ${name}: ${type};\n`);
    return `${given.join('')}\n${code}\nexport {};\n`;
  });
}
