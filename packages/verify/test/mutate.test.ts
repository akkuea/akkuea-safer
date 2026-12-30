import { expect, test } from 'bun:test';
import { mutantsOf } from '../src/mutate.ts';

const changes = (source: string) => mutantsOf(source).map(({ from, to }) => `${from} -> ${to}`);

test('makes one mistake in each copy of the file', () => {
  const source = "const isLate = (left: number) => left < 0;\nconst round = 'up';\n";
  const [first, second, third, ...others] = mutantsOf(source);
  expect(others).toEqual([]);
  expect(first).toMatchObject({ line: 1, source: source.replace('<', '<=') });
  expect(second).toMatchObject({ line: 1, source: source.replace('0', '1') });
  expect(third).toMatchObject({ line: 2, source: source.replace('up', 'down') });
});

test('knows the mistakes that change what is paid', () => {
  expect(changes('if (a && !b) pay(1n + 2_0n);')).toEqual([
    'a && !b -> false',
    '&& -> ||',
    '!b -> b',
    '+ -> -',
    '1n -> 2n',
    '2_0n -> 21n',
  ]);
  expect(changes('paid = isDue ? true : false;')).toEqual([
    'isDue -> !(isDue)',
    'true -> false',
    'false -> true',
  ]);
});

test('leaves alone what does nothing when the program runs', () => {
  expect(changes("import a from 'up';\ntype A = 1 | true;\ninterface B { c: 2 }\n")).toEqual([]);
});
