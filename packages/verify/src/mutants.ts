#!/usr/bin/env bun
/**
 * Makes one mistake at a time in the code that decides what is paid, and runs the tests each time. A mistake
 * that no test notices is one that somebody could make for real. It works on copies of the last commit, needs
 * no network and takes some minutes.
 *
 *   bun run mutants
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { $ } from 'bun';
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

/** The files that decide how much is owed, how much is paid, to whom and when. */
const FILES = [
  'packages/core/src/fixed.ts',
  'packages/core/src/liquidation.ts',
  'packages/core/src/position.ts',
  'packages/core/src/remedy.ts',
  'packages/core/src/scenario.ts',
  'packages/actions/src/authorize.ts',
  'packages/actions/src/net.ts',
  'packages/actions/src/payment.ts',
  'packages/actions/src/watch.ts',
];
const TESTS = ['packages/core', 'packages/actions'];
/** A mistake can make a loop endless, and the tests notice that by never ending. */
const PATIENCE = 60_000;

const passes = async (place: string) => {
  const run = Bun.spawn(['bun', 'test', '--bail', ...TESTS], {
    cwd: place,
    stdout: 'ignore',
    stderr: 'ignore',
    timeout: PATIENCE,
  });
  return (await run.exited) === 0;
};

if (import.meta.main) {
  const root = fileURLToPath(new URL('../../..', import.meta.url));
  const work = await mkdtemp(join(tmpdir(), 'mutants-'));
  const all = (
    await Promise.all(
      FILES.map(async (path) => {
        const { stdout } = await $`git show HEAD:${path}`.cwd(root).quiet();
        const original = stdout.toString();
        return mutantsOf(original).map((mutant) => ({ path, original, mutant }));
      }),
    )
  ).flat();
  const queue = [...all];
  const missed: (typeof all)[number][] = [];
  try {
    await Promise.all(
      Array.from({ length: availableParallelism() }, async (_, index) => {
        const place = join(work, String(index));
        await $`git clone --quiet ${root} ${place} && cd ${place} && bun install --frozen-lockfile`.quiet();
        if (!(await passes(place))) throw new Error('the tests fail before any mistake');
        for (let next = queue.shift(); next; next = queue.shift()) {
          const { path, original, mutant } = next;
          await Bun.write(join(place, path), mutant.source);
          if (await passes(place)) missed.push(next);
          await Bun.write(join(place, path), original);
        }
      }),
    );
  } finally {
    await rm(work, { recursive: true, force: true });
  }

  for (const path of FILES) {
    const here = all.filter((one) => one.path === path).length;
    const left = missed.filter((one) => one.path === path).length;
    console.log(`${String(here - left).padStart(4)} of ${String(here).padEnd(4)} ${path}`);
  }
  console.log(`${String(all.length - missed.length).padStart(4)} of ${all.length} noticed\n`);
  for (const { path, mutant } of missed.toSorted((a, b) => a.mutant.line - b.mutant.line)) {
    console.log(`Not noticed: ${path}:${mutant.line}, ${mutant.from} written as ${mutant.to}`);
  }
}
