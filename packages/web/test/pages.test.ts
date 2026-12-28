import { describe, expect, test } from 'bun:test';
import { act, input, search, visit } from '../src/client/actions.ts';
import { exampleLookup } from '../src/client/example.ts';
import { en } from '../src/client/messages.en.ts';
import { es } from '../src/client/messages.es.ts';
import { EXAMPLE, parseRoute, type Route } from '../src/client/route.ts';
import { noTrial, type Reading, type State } from '../src/client/state.ts';
import { page } from '../src/client/views/shell.ts';
import type { Lookup } from '../src/shared/loans.ts';
import { failures, hardCases, only } from './sandbox.ts';

const NOW = 1_800_000_000;
const cases = hardCases(NOW);

const ready = (
  lookup: Lookup,
  of = EXAMPLE,
  again: 'no' | 'reading' | 'failed' = 'no',
): Reading => ({
  status: 'ready',
  of,
  lookup,
  readAt: NOW,
  again,
});
const stateAt = (route: Route, changes: Partial<State> = {}): State => ({
  route,
  language: 'en',
  dark: true,
  now: NOW,
  reading: ready(exampleLookup(NOW)),
  search: { text: '', invalid: false },
  fall: 0,
  trial: noTrial,
  scenario: {},
  ...changes,
});
/** What a page says, without its drawings and symbols. */
const words = (state: State) =>
  page(state)
    .text.replace(/<[^>]+>/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ');

const example = (loan: string) => stateAt({ page: 'loan', of: EXAMPLE, loan });
const hard = (name: string, changes: Partial<State> = {}) => {
  const loan = cases[name];
  if (!loan) throw new Error(`no case ${name}`);
  return stateAt(
    { page: 'loan', of: '1', loan: loan.id },
    { reading: ready(only(loan), '1'), ...changes },
  );
};

const VOID = new Set(['input', 'path', 'rect', 'circle', 'br']);
/** The tags that are open where they should not be. */
function unbalanced(markup: string): string[] {
  const open: string[] = [];
  const wrong: string[] = [];
  for (const [, close, name = '', self] of markup.matchAll(
    /<(\/?)([a-z][a-z0-9-]*)(?:"[^"]*"|[^>"])*?(\/?)>/g,
  )) {
    if (VOID.has(name) || self) continue;
    if (!close) open.push(name);
    else if (open.pop() !== name) wrong.push(name);
  }
  return [...wrong, ...open];
}

const everyPage: [string, State][] = [
  ['start', stateAt({ page: 'home' })],
  ['start after a mistake', stateAt({ page: 'home' }, { search: { text: '"x', invalid: true } })],
  ['method', stateAt({ page: 'method' })],
  ['overview', stateAt({ page: 'overview', of: EXAMPLE })],
  ['scenario', stateAt({ page: 'scenario', of: EXAMPLE }, { scenario: { XLM: -30 } })],
  ['scenario, crash', act(stateAt({ page: 'scenario', of: EXAMPLE }), 'fall-together', '30')],
  ['loan one, a small move', input(example('one'), 'move', '10')],
  ['loan one, a large move', input(example('one'), 'move', '200')],
  ...['one', 'two', 'three'].map((loan): [string, State] => [`loan ${loan}`, example(loan)]),
  ...Object.keys(cases).flatMap((name): [string, State][] => [
    [name, hard(name)],
    [`${name}, overview`, hard(name, { route: { page: 'overview', of: '1' } })],
    [`${name}, scenario`, hard(name, { route: { page: 'scenario', of: '1' } })],
  ]),
  ['start with nothing left', stateAt({ page: 'home' }, { fall: 100 })],
  ...(['reading', 'failed'] as const).map((again): [string, State] => [
    `old numbers, ${again} again`,
    stateAt(
      { page: 'overview', of: '1' },
      { now: NOW + 600, reading: ready({ ...exampleLookup(NOW), leftOut: 3 }, '1', again) },
    ),
  ]),
  [
    'reading',
    stateAt({ page: 'overview', of: '1' }, { reading: { status: 'reading', of: '1', slow: true } }),
  ],
  [
    'nothing found',
    stateAt(
      { page: 'overview', of: '1' },
      { reading: ready({ network: 'mainnet', loans: [], leftOut: 0 }, '1') },
    ),
  ],
  ...failures.map((failure): [string, State] => [
    `failed: ${failure}`,
    stateAt({ page: 'overview', of: '1' }, { reading: { status: 'failed', of: '1', failure } }),
  ]),
];

describe.each(['en', 'es'] as const)('every page in %s', (language) => {
  test.each(everyPage)('is whole: %s', (_, state) => {
    const { text } = page({ ...state, language });
    expect(unbalanced(text)).toEqual([]);
    expect(text).not.toMatch(/undefined|NaN|\[object|null/);
    expect(text.match(/<h1/g)).toHaveLength(1);
    const ids = [...text.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

test('no text is left in the other language', () => {
  const texts = (value: unknown): string[] =>
    typeof value === 'string'
      ? [value]
      : typeof value === 'object' && value !== null
        ? Object.values(value).flatMap(texts)
        : [];
  const same = texts(en).filter((text) => texts(es).includes(text));
  expect(same).toEqual([]);
});

describe.each([
  ['en', 'We only read Blend v2.1'],
  ['es', 'Solo leemos Blend v2.1'],
] as const)('in %s, a borrower on Blend v2 is told to look there', (language, only) => {
  const blend = 'href="https://mainnet.blend.capital/dashboard/"';

  test('when the search finds nothing', () => {
    const none = ready({ network: 'mainnet', loans: [], leftOut: 0 }, '1');
    const { text } = page({
      ...stateAt({ page: 'overview', of: '1' }, { reading: none }),
      language,
    });
    expect(text).toContain(only);
    expect(text).toContain(blend);
  });

  test('when it finds other loans', () => {
    const some = ready(exampleLookup(NOW), '1');
    const { text } = page({
      ...stateAt({ page: 'overview', of: '1' }, { reading: some }),
      language,
    });
    expect(text).toContain(only);
    expect(text).toContain(blend);
  });
});

describe('a loan', () => {
  test('says how far it is, what moves it and what to do', () => {
    const text = words(example('one'));
    expect(text).toContain('XLM can fall 3.2% before liquidation starts');
    expect(text).toContain('uses a price from 14 min ago');
    expect(text).toContain('$1,606.50 ÷ $1,555.00 1.0331');
    expect(text).toContain('Before 1.03');
    expect(text).toContain('After 1.50');
  });

  test('that is open says so first, and promises nothing', () => {
    const text = words(hard('open'));
    expect(text).toContain('This loan can be liquidated now');
    expect(text).toContain('Open XOXNO and check before you pay anything');
    expect(text).not.toContain('room for now');
    expect(text).toContain('Can be liquidated now 0.0%');
    expect(text).not.toContain('No single price');
  });

  test('with an old price does not say how much room there is as a fact', () => {
    expect(words(hard('old'))).toContain('We cannot tell how much room you have');
  });

  test('with dollars as collateral warns about what is borrowed', () => {
    const text = words(hard('dollars'));
    expect(text).toContain('XLM can rise 10.4% before liquidation starts');
    expect(text).toContain('Close to liquidation');
    expect(text).toContain('USDC falls 9.4%');
    expect(text).not.toContain('cannot tell');
  });

  test('without a price shows amounts and no health', () => {
    const text = words(hard('unpriced'));
    expect(text).toContain('There is no health factor right now');
    expect(text).toContain('3,200.0000');
    expect(text).not.toContain('$');
  });

  test('warns when the protocol says something else', () => {
    expect(words(hard('disagreement'))).toContain('The protocol says 1.2000');
  });

  test('says what a pool does not allow', () => {
    const adding = act(hard('frozen'), 'plan-kind', 'add');
    expect(words(adding)).toContain('This pool is frozen');
    expect(words(adding)).toContain('does not take collateral now');
  });
});

test('old numbers say how old they are', () => {
  const later = hard('old', { now: NOW + 600 });
  expect(words(later)).toContain('These numbers are from 10 min ago');
  const cases4 = cases['disagreement'];
  if (!cases4) return;
  const failed = { ...later, reading: ready(only(cases4), '1', 'failed') };
  expect(words(failed)).toContain('We could not reach Stellar');
});

test('examples say that they are examples, on every page', () => {
  for (const route of ['#/example', '#/example/scenario', '#/example/one'].map(parseRoute)) {
    expect(words(stateAt(route))).toContain('These loans are invented');
  }
});

describe('trying things', () => {
  test('a price that falls', () => {
    const text = words(input(example('one'), 'move', '100'));
    expect(text).toContain('Health would be 0.92, and anyone could liquidate this loan.');
    expect(text).toContain('With your plan, 1.35.');
  });

  test('an amount, typed or dragged, up to the whole debt', () => {
    expect(words(input(example('one'), 'amount', '100'))).toContain('After 1.10');
    expect(words(input(example('one'), 'amount-slider', '1000'))).toContain('After No debt');
    expect(words(input(example('one'), 'amount', '999999'))).toContain('After No debt');
    const typing = example('one');
    expect(input(typing, 'amount', 'abc').trial).toEqual(typing.trial);
  });

  test('another goal, asset or kind of plan', () => {
    const goal = act(example('one'), 'plan-goal', '2000000000000000000');
    expect(words(goal)).toContain('After 2.00');
    const added = act(example('one'), 'plan-kind', 'add');
    expect(page(added).text).toContain('value="8134.46"');
    const other = act(example('three'), 'plan-market', 'EURC');
    expect(other.trial.plan?.market).toBe('EURC');
    expect(act(example('one'), 'asset', 'USDC').trial.asset).toBe('USDC');
    expect(words(act(example('one'), 'asset', 'USDC'))).toContain('If USDC rises');
  });

  test('several prices at once', () => {
    const start = stateAt({ page: 'scenario', of: EXAMPLE });
    expect(words(start)).toContain('What if prices move?');
    expect(words(input(start, 'scenario-XLM', '-10'))).toContain('Example 1 could be liquidated');
    const together = act(start, 'fall-together', '30');
    expect(together.scenario).toEqual({ XLM: -30, EURC: -30 });
    expect(words(together)).toContain('2 of your 3 loans could be liquidated');
    expect(words(act(together, 'fall-together', '0'))).toContain('What if prices move?');
    expect(words(input(start, 'scenario-XLM', '10'))).toContain('None of your loans');
  });

  test('is forgotten on another page, except for the prices of the same address', () => {
    const tried = input(input(example('one'), 'move', '50'), 'scenario-XLM', '-10');
    const next = visit(tried, { page: 'loan', of: EXAMPLE, loan: 'two' });
    expect(next.trial).toEqual(noTrial);
    expect(next.scenario).toEqual({ XLM: -10 });
    expect(visit(tried, { page: 'home' }).scenario).toEqual({});
  });

  test('changes nothing where there is no loan to try it on', () => {
    const home = stateAt({ page: 'home' });
    expect(input(home, 'move', '5')).toEqual(home);
    expect(act(home, 'nothing', '')).toBe(home);
    expect(input(home, 'nothing', '')).toBe(home);
    expect(act({ ...home, reading: null }, 'fall-together', '10').scenario).toEqual({});
  });
});

test('the language, the theme and the slider of the start page', () => {
  const home = stateAt({ page: 'home' });
  expect(words(act(home, 'language', ''))).toContain('Mira qué tan lejos');
  expect(act(act(home, 'language', ''), 'language', '').language).toBe('en');
  expect(act(home, 'theme', '').dark).toBe(false);
  expect(words(input(home, 'fall', '75'))).toContain('7.5%');
});

test('a search leads to a page, or says what is wrong', () => {
  const typed = (text: string) => search(input(stateAt({ page: 'home' }), 'query', text));
  expect(typed('#127').to).toBe('#/at/127');
  const wrong = typed('hello');
  expect(wrong.to).toBeUndefined();
  expect(words(wrong.state)).toContain('Enter an address');
});
