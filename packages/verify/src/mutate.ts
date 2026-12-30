import ts from 'typescript';

export interface Mutant {
  /** Where the change begins, counted from 1. */
  readonly line: number;
  /** The code before and after. */
  readonly from: string;
  readonly to: string;
  /** The whole file with that one mistake in it. */
  readonly source: string;
}

const { SyntaxKind } = ts;

/** What somebody could write instead of each operator. */
const INSTEAD: Partial<Record<ts.SyntaxKind, string>> = {
  [SyntaxKind.LessThanToken]: '<=',
  [SyntaxKind.LessThanEqualsToken]: '<',
  [SyntaxKind.GreaterThanToken]: '>=',
  [SyntaxKind.GreaterThanEqualsToken]: '>',
  [SyntaxKind.EqualsEqualsEqualsToken]: '!==',
  [SyntaxKind.ExclamationEqualsEqualsToken]: '===',
  [SyntaxKind.AmpersandAmpersandToken]: '||',
  [SyntaxKind.BarBarToken]: '&&',
  [SyntaxKind.BarBarEqualsToken]: '&&=',
  [SyntaxKind.PlusToken]: '-',
  [SyntaxKind.MinusToken]: '+',
  [SyntaxKind.AsteriskToken]: '/',
  [SyntaxKind.SlashToken]: '*',
};
const OTHER_WAY: Readonly<Record<string, string>> = { up: 'down', down: 'up' };

/** Every mistake that this knows how to make in a file, one in each copy of it. */
export function mutantsOf(source: string): Mutant[] {
  const file = ts.createSourceFile('file.ts', source, ts.ScriptTarget.Latest, true);
  const mutants: Mutant[] = [];
  const change = (node: ts.Node, to: string) => {
    const [start, end] = [node.getStart(file), node.getEnd()];
    mutants.push({
      line: file.getLineAndCharacterOfPosition(start).line + 1,
      from: source.slice(start, end),
      to,
      source: source.slice(0, start) + to + source.slice(end),
    });
  };
  const visit = (node: ts.Node): void => {
    // Types and imports do nothing when the program runs.
    if (ts.isTypeNode(node) || ts.isImportDeclaration(node) || ts.isInterfaceDeclaration(node))
      return;
    if (ts.isBinaryExpression(node)) {
      const to = INSTEAD[node.operatorToken.kind];
      if (to !== undefined) change(node.operatorToken, to);
    } else if (ts.isPrefixUnaryExpression(node)) {
      const isSign =
        node.operator === SyntaxKind.MinusToken || node.operator === SyntaxKind.ExclamationToken;
      if (isSign) change(node, node.operand.getText(file));
    } else if (ts.isIfStatement(node)) {
      change(node.expression, 'false');
    } else if (ts.isConditionalExpression(node)) {
      change(node.condition, `!(${node.condition.getText(file)})`);
    } else if (node.kind === SyntaxKind.TrueKeyword) {
      change(node, 'false');
    } else if (node.kind === SyntaxKind.FalseKeyword) {
      change(node, 'true');
    } else if (ts.isStringLiteral(node)) {
      const to = OTHER_WAY[node.text];
      if (to !== undefined) change(node, `'${to}'`);
    } else if (ts.isBigIntLiteral(node)) {
      change(node, `${BigInt(node.text.replaceAll('_', '').slice(0, -1)) + 1n}n`);
    } else if (ts.isNumericLiteral(node)) {
      change(node, String(Number(node.text) + 1));
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return mutants;
}
