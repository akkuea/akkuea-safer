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
import { mutantsOf } from './mutate.ts';

/** The files that decide how much is owed, how much is paid, to whom and when. */
const FILES = [
  'packages/core/src/fixed.ts',
  'packages/core/src/liquidation.ts',
  'packages/core/src/offset.ts',
  'packages/core/src/position.ts',
  'packages/core/src/remedy.ts',
  'packages/core/src/scenario.ts',
  'packages/actions/src/authorize.ts',
  'packages/actions/src/net.ts',
  'packages/actions/src/offset.ts',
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
