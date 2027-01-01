import { createPosition, parseWad } from '@akkuea/safer-core';
import { describe, expect, test } from 'bun:test';
import { act, input, search, visit } from '../src/client/actions.ts';
import { demoOf, type Demo } from '../src/client/demo.ts';
import { exampleLookup, inventedLoan } from '../src/client/example.ts';
import { howOften } from '../src/client/history.ts';
import { en } from '../src/client/messages.en.ts';
import { es } from '../src/client/messages.es.ts';
import { EXAMPLE, parseRoute, type Route } from '../src/client/route.ts';
import { calm, noTrial, type Reading, type State, type Watched } from '../src/client/state.ts';
import type { KeptNet } from '../src/client/testnet.ts';
import { page } from '../src/client/views/shell.ts';
import type { Check } from '../src/shared/check.ts';
import type { Loan, Lookup } from '../src/shared/loans.ts';
import { NOBODY } from './network.ts';
import { nets } from './practice.ts';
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
  trial: noTrial,
  scenario: {},
  ...calm,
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

const wallet = { kind: 'practice', address: NOBODY } as const;
/** A loan on testnet, for whoever owns it or for somebody else. */
const practised = (changes: Partial<State> = {}) => {
  const of = `testnet/${NOBODY}`;
  const lookup: Lookup = { ...exampleLookup(NOW), network: 'testnet' };
  return stateAt(
    { page: 'loan', of, loan: 'one' },
    { reading: ready(lookup, of), wallet, ...changes },
  );
};
const firstDebt = ({ reading }: State): string => {
  const [loan] = reading?.status === 'ready' ? reading.lookup.loans : [];
  const [owed] = loan?.status === 'valued' ? loan.position.debt : [];
  return owed?.market ?? '';
};
const WAD_AND_HALF = 1_500000000000000000n;
/** The same loan, with some dollars as collateral too. */
const withReserve = (dollars: string): State => {
  const state = practised();
  const { reading } = state;
  if (reading?.status !== 'ready') throw new Error('it is read');
  const loans = reading.lookup.loans.map((loan): Loan => {
    const [owed] = loan.status === 'valued' ? loan.position.debt : [];
    if (loan.status !== 'valued' || loan.id !== 'one' || !owed) return loan;
    const amount = parseWad(dollars);
    const held = { ...owed, amount, value: amount, weighted: (amount * 8n) / 10n };
    const { collateral, debt } = loan.position;
    return { ...loan, position: createPosition({ collateral: [...collateral, held], debt }) };
  });
  return { ...state, reading: { ...reading, lookup: { ...reading.lookup, loans } } };
};
const kept: KeptNet = {
  net: 'waiting',
  owner: NOBODY,
  loan: 'one',
  limit: 1_100000000000000000n,
  amount: 100n * 10n ** 18n,
  asset: 'USDC',
};
const watching = (watched: Partial<Watched>): State =>
  stateAt(
    { page: 'net', net: 'waiting' },
    {
      watched: {
        net: 'waiting',
        look: null,
        then: null,
        lookedAt: NOW,
        busy: false,
        problem: null,
        misuse: null,
        copied: null,
        ...watched,
      },
    },
  );
const practising = { what: 'practice', protocol: 'xoxno', done: [], signing: false } as const;
const done = [{ step: 'fund' }, { step: 'trust', hash: 'abc' }] as const;
const no = { why: 'refused', said: 'Error(Contract, #10)' } as const;

const blendCheck: Check = {
  protocol: 'blend',
  ledger: 66_237_390,
  action: 'borrow',
  asset: 'USDC',
  decimals: 7,
  limit: 576_7177818n,
  atLimit: 'allowed',
  pastLimit: 'refused',
};
const xoxnoCheck: Check = {
  protocol: 'xoxno',
  ledger: 7,
  safer: 11n * 10n ** 17n,
  contract: 11n * 10n ** 17n,
};
const checked = (check: Check) => hard('open', { check: { status: 'done', check, took: 1234 } });

const [, onTestnetNow] = exampleLookup(NOW).loans;
if (onTestnetNow?.status !== 'valued') throw new Error('the example has a second loan');
const opened: Demo = { ...demoOf('xoxno'), before: onTestnetNow, opened: done, at: 'sign' };
const signed: Demo = { ...opened, net: { ...kept, limit: 1_200000000000000000n }, at: 'steal' };
const fallen: Demo = {
  ...signed,
  answers: [
    { what: 'as signed', said: null },
    { what: 'steal', said: 'no' },
    { what: 'pay more', said: 'no' },
  ],
  fell: 'fff',
  at: 'rescue',
};
const saved: Demo = { ...fallen, look: nets.sent, after: onTestnetNow, seconds: 47, at: 'return' };
const demos: [string, Demo | null][] = [
  ['before', null],
  ['just begun', demoOf('blend')],
  ['opening', { ...demoOf('blend'), moved: true, opened: done }],
  ['opened', opened],
  ['signed', signed],
  ['not stolen', { ...fallen, fell: undefined as never, at: 'fall' }],
  ['fallen', fallen],
  ['saved', saved],
  ['over', { ...saved, settled: 'eee', at: null }],
  ['stopped', { ...opened, problem: no }],
  ['saved, and stopped', { ...saved, problem: no }],
];

const everyPage: [string, State][] = [
  ['rehearsing', hard('open', { rehearsal: { status: 'busy' } })],
  ['rehearsing without an answer', hard('open', { rehearsal: { status: 'failed' } })],
  ...(['accepted', 'short', 'refused'] as const).map((answer): [string, State] => [
    `rehearsed: ${answer}`,
    hard('open', {
      rehearsal: {
        status: 'done',
        rehearsed: { answer, ledger: 7, code: answer === 'refused' ? 1205 : null },
      },
    }),
  ]),
  ['asking a contract', hard('open', { check: { status: 'busy' } })],
  [
    'a contract that does not answer',
    hard('open', { check: { status: 'failed', failure: 'busy' } }),
  ],
  ['equal to the contract', checked(xoxnoCheck)],
  ['different from the contract', checked({ ...xoxnoCheck, contract: 1n })],
  ['an exact limit', checked(blendCheck)],
  [
    'an unclear limit',
    checked({ ...blendCheck, action: 'withdraw', atLimit: 'unclear', decimals: 0 }),
  ],
  ['nothing to ask a contract', checked({ protocol: 'none', ledger: 7 })],

  ['practice', stateAt({ page: 'practice' })],
  ['practice, copy', stateAt({ page: 'practice', like: { protocol: 'blend', health: '1.07' } })],
  ['practice, starting', stateAt({ page: 'practice' }, { work: practising })],
  [
    'practice, signing',
    stateAt({ page: 'practice' }, { work: { ...practising, done, signing: true } }),
  ],
  [
    'practice, stopped',
    stateAt({ page: 'practice' }, { work: { ...practising, done, problem: no } }),
  ],
  ['testnet loan', practised()],
  ['testnet loan of somebody else', practised({ wallet: null })],
  ['testnet loan, adding', act(practised(), 'plan-kind', 'add')],
  ['testnet loan, with nets', practised({ nets: [kept, { ...kept, net: 'used', hash: 'abc' }] })],
  ...(['pay', 'net'] as const).flatMap((what): [string, State][] => [
    [`testnet loan, ${what}`, practised({ work: { what, signing: false } })],
    [`testnet loan, ${what}, signing`, practised({ work: { what, signing: true } })],
    [`testnet loan, ${what}, refused`, practised({ work: { what, signing: false, problem: no } })],
  ]),
  ['testnet loan, paid', practised({ work: { what: 'pay', signing: false, hash: 'abc' } })],
  ...Object.entries(nets).map(([name, look]): [string, State] => [
    `net ${name}`,
    watching({ look }),
  ]),
  ['net, stealing', watching({ look: nets.waiting, misuse: { status: 'busy' } })],
  [
    'net, not stolen',
    watching({
      look: nets.waiting,
      misuse: {
        status: 'done',
        answers: [
          { what: 'as signed', said: null },
          { what: 'steal', said: 'HostError: Error(Auth, InvalidAction)' },
          { what: 'pay more', said: 'HostError: Error(Contract, #10)' },
        ],
      },
    }),
  ],
  [
    'net, no answer about stealing',
    watching({ look: nets.waiting, misuse: { status: 'failed', problem: no } }),
  ],
  [
    'net, cancelling',
    { ...watching({ look: nets.waiting }), wallet, work: { what: 'cancel', signing: true } },
  ],
  [
    'net, not cancelled',
    {
      ...watching({ look: nets.waiting }),
      wallet,
      work: { what: 'cancel', signing: false, problem: no },
    },
  ],
  ...(
    [
      ['falling', { what: 'fall', signing: false }],
      ['falling, signing', { what: 'fall', signing: true }],
      ['fell', { what: 'fall', signing: false, hash: 'abc' }],
      ['did not fall', { what: 'fall', signing: false, problem: no }],
    ] as const
  ).map(([name, work]): [string, State] => [
    `net, ${name}`,
    { ...watching({ look: nets.waiting }), wallet, work },
  ]),
  ['net, first look', watching({ busy: true })],
  ['net, two steps', watching({ look: nets.waiting, then: { net: 'second', look: null } })],
  [
    'net, second step sent',
    watching({ look: nets.sent, then: { net: 'second', look: nets.sent } }),
  ],
  ['net, looking again', watching({ look: nets.waiting, busy: true, copied: 'address' })],
  ['net, out of reach', watching({ look: nets.waiting, problem: { why: 'unreachable' } })],
  ['net, damaged', watching({ problem: { why: 'refused', said: 'its text is damaged' } })],

  ['start', stateAt({ page: 'home' })],
  ['app', stateAt({ page: 'app' })],
  ['app, with nets', stateAt({ page: 'app' }, { nets: [kept] })],
  ...demos.map(([name, demo]): [string, State] => [
    `demo, ${name}`,
    stateAt({ page: 'demo' }, { demo }),
  ]),
  ['app after a mistake', stateAt({ page: 'app' }, { search: { text: '"x', invalid: true } })],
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
    [`${name}, tower`, hard(name, { route: { page: 'tower', of: '1' } })],
  ]),
  ...(['low', 'rising', 'high'] as const).map((sea): [string, State] => [
    `start, with the sea ${sea}`,
    stateAt({ page: 'home' }, { stage: { net: 'used', sound: true, sea, at: '$0.0794' } }),
  ]),
  ['tower', stateAt({ page: 'tower', of: EXAMPLE })],
  ['tower of another loan', stateAt({ page: 'tower', of: EXAMPLE, loan: 'three' })],
  [
    'tower that fell',
    stateAt({ page: 'tower', of: EXAMPLE }, { stage: { ...calm.stage, sea: 'high' } }),
  ],
  [
    'tower, reading',
    stateAt({ page: 'tower', of: '1' }, { reading: { status: 'reading', of: '1', slow: true } }),
  ],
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

test('the language and the theme', () => {
  const home = stateAt({ page: 'home' });
  expect(words(act(home, 'language', ''))).toContain('¿Cuánto puede CAER?');
  expect(act(act(home, 'language', ''), 'language', '').language).toBe('en');
  expect(act(home, 'theme', '').dark).toBe(false);
});

test('a search leads to a page, or says what is wrong', () => {
  const typed = (text: string) => search(input(stateAt({ page: 'app' }), 'query', text));
  expect(typed('#127').to).toBe('#/at/127/tower');
  const wrong = typed('hello');
  expect(wrong.to).toBeUndefined();
  expect(words(wrong.state)).toContain('Enter an address');
});

describe('the tower of an address', () => {
  const tower = (loan?: string) =>
    stateAt({ page: 'tower', of: EXAMPLE, ...(loan !== undefined && { loan }) });

  test('is the one of the most urgent loan, unless somebody chose another', () => {
    expect(words(tower())).toContain('XLM can fall 3.2% before liquidation starts');
    expect(page(tower()).text).toContain('href="#/example/tower/two"');
    expect(words(tower('two'))).toContain('EURC can fall');
    expect(words(tower('gone'))).toContain('XLM can fall 3.2%');
  });

  test('says which way the price has to go', () => {
    const rising = hard('dollars', { route: { page: 'tower', of: '1' } });
    expect(words(rising)).toContain('How far can it RISE?');
    expect(words(rising)).toContain('Send the price up');
  });

  test('says that nothing on it is real except the loan', () => {
    expect(words(tower())).toContain('signs and moves nothing');
  });

  test('of an open loan lies under water, with nothing to press', () => {
    const open = hard('open', {
      route: { page: 'tower', of: '1' },
      stage: { ...calm.stage, sea: 'high' },
    });
    expect(words(open)).toContain('This loan can be liquidated now');
    expect(page(open).text).toMatch(/class="buttons acts"\s+hidden/);
    expect(page(open).text).not.toContain('data-value="again"');
  });

  test('without a debt is the usual page', () => {
    const { text } = page(hard('noDebt', { route: { page: 'tower', of: '1' } }));
    expect(text).not.toContain('<safer-tower');
    expect(text).toContain('This loan only holds collateral');
  });
});

describe('on testnet', () => {
  test('only the owner of a loan can sign for it', () => {
    const mine = page(practised()).text;
    expect(mine).toContain('data-action="pay"');
    expect(mine).toContain('data-action="sign-net"');
    const theirs = page(practised({ wallet: { ...wallet, address: 'GABC' } })).text;
    expect(theirs).not.toContain('data-action="pay"');
    expect(theirs).toContain('Connect Varial');
  });

  test('nothing asks for a signature on mainnet', () => {
    const { text } = page(hard('open', { wallet }));
    expect(text).not.toContain('data-action="pay"');
    expect(text).not.toContain('data-action="sign-net"');
    // Only a copy of it, with test money.
    expect(text).toMatch(/href="#\/practice\/xoxno\/\d+\.\d\d"/);
  });

  test('a copy says how near it is to the real loan', () => {
    const copy = (health: string) =>
      stateAt({ page: 'practice', like: { protocol: 'blend', health } }, { work: practising });
    const near = words(copy('1.23'));
    expect(near).toContain('Open a copy with a health of 1.23');
    expect(near).toContain('Owe dollars, to a health of 1.23');
    expect(near).not.toContain('nearest');
    expect(near).not.toContain('XOXNO');
    expect(words(copy('1.07'))).toContain('The real one is at 1.07, and 1.15 is the nearest');
    expect(words({ ...copy('1.07'), language: 'es' })).toContain(
      'El real está en 1.07, y 1.15 es lo más cercano que abrimos. ',
    );
    expect(words(copy('55.00'))).toContain('Open a copy with a health of 10.00');
  });

  test('a net says what it will do before anybody signs it', () => {
    const higher = act(practised(), 'net-limit', String(1_500000000000000000n));
    const chosen = act(act(higher, 'net-days', '14'), 'net-half', 'no');
    expect(chosen.wish).toEqual({
      limit: 1_500000000000000000n,
      days: 14,
      half: false,
      goal: null,
      from: 'wallet',
      twice: false,
    });
    expect(words(chosen)).toContain('If health falls below 1.50, repay');
    expect(words(chosen)).toContain('it would be sent right after you sign');
    expect(words(chosen)).toMatch(/right at your limit, it would lift health to [\d.]+\./);
    const lower = act(higher, 'net-limit', String(1_050000000000000000n));
    expect(words(lower)).toContain('This one is close');
    expect(words(higher)).not.toContain('This one is close');
    const varial = { ...higher, wallet: { ...wallet, kind: 'varial' } } as const;
    expect(words(varial)).toContain('ask you to sign 2 times');
    expect(words({ ...varial, language: 'es' })).toContain('te pedirá firmar 2 veces');
    expect(page(input(chosen, 'amount', '0')).text).toMatch(/data-action="sign-net"\s+disabled/);
  });

  test('a net can start from the health to go back to, instead of an amount', () => {
    const goal = String(1_500000000000000000n);
    const chosen = act(practised(), 'net-goal', goal);
    // What it says that a repayment right at the limit does is what they asked for.
    expect(words(chosen)).toContain('it would lift health to 1.50.');
    // Another limit keeps the goal, and takes another amount.
    const lower = act(chosen, 'net-limit', String(1_100000000000000000n));
    expect(lower.trial.plan?.amount).toBeGreaterThan(chosen.trial.plan?.amount ?? 0n);
    expect(words(lower)).toContain('it would lift health to 1.50.');
    // A goal that is not above the limit is none, and an amount of their own replaces it.
    expect(act(chosen, 'net-limit', goal).wish.goal).toBeNull();
    expect(input(chosen, 'amount', '1').wish.goal).toBeNull();
    expect(act(chosen, 'plan-goal', goal).wish.goal).toBeNull();
    const adding = act(practised(), 'plan-kind', 'add');
    expect(act(adding, 'net-goal', goal).trial.plan).toEqual(adding.trial.plan);
  });

  test('a net can pay in two steps', () => {
    const chosen = act(practised(), 'net-steps', 'two');
    expect(words(chosen)).toMatch(
      /below 1\.20, repay ([\d.]+) USDC from your wallet\. If it still falls below 1\.10, repay \1 USDC more/,
    );
    // The first step alone is what a wallet with less would pay.
    expect(page(chosen).text).not.toContain('data-action="net-half"');
    const varial = { ...chosen, wallet: { ...wallet, kind: 'varial' } } as const;
    expect(words(varial)).toContain('ask you to sign 2 times. Each step has a number of its own');
    expect(words({ ...varial, language: 'es' })).toMatch(
      /Si aún así baja de 1\.10, paga .* número propio/,
    );
    expect(act(chosen, 'net-steps', 'one').wish.twice).toBeFalse();

    const opened = visit(chosen, { page: 'net', net: 'a', then: 'b' });
    expect(opened.watched?.then).toEqual({ net: 'b', look: null });
  });

  test('a loan can pay by itself, once it holds some of what it owes', () => {
    const chosen = act(practised(), 'net-from', 'loan');
    expect(words(chosen)).toContain('repaying today helps more');
    expect(words(chosen)).toContain('XOXNO refuses it when it is too small');
    expect(words(chosen)).toMatch(/repay ([\d.]+) USDC with collateral of the loan\./);
    expect(words(chosen)).toMatch(/Add [\d.]+ USDC from your wallet, and then sign/);
    expect(page(chosen).text).toContain('data-action="add-reserve"');
    expect(page(chosen).text).not.toContain('data-action="sign-net"');
    expect(page(chosen).text).not.toContain('data-action="net-half"');
    expect(words(chosen)).not.toContain('right at your limit');
    expect(act(chosen, 'net-from', 'wallet').wish.from).toBe('wallet');

    const ready = act(
      act(withReserve('5000'), 'net-from', 'loan'),
      'net-goal',
      String(WAD_AND_HALF),
    );
    expect(page(ready).text).toContain('data-action="sign-net"');
    // More than from the wallet, because that collateral counted for health too.
    const fromWallet = act(ready, 'net-from', 'wallet');
    expect(ready.trial.plan?.amount).toBeGreaterThan(fromWallet.trial.plan?.amount ?? 0n);
    expect(words(input(ready, 'amount', '200'))).toMatch(/it would lift health to 1\.\d\d\./);
    const twice = { ...act(ready, 'net-steps', 'two'), language: 'es' } as const;
    expect(words(twice)).toContain('con garantía del préstamo. Si aún así baja');
    expect(words({ ...chosen, language: 'es' })).toMatch(/Agrega [\d.]+ USDC desde tu billetera/);
  });

  test('a net of the loan itself says what it pays with, and until when', () => {
    const look = { ...nets.waiting, from: 'loan', lowest: 1_043200000000000000n } as const;
    expect(words(watching({ look }))).toContain(
      'The protocol takes it while health is above 1.05.',
    );
    expect(words(watching({ look }))).toContain('with collateral of the same asset');
    const safe = words(watching({ look: { ...look, lowest: 0n } }));
    expect(safe).not.toContain('The protocol takes it while');
    for (const state of ['short', 'refused'] as const) {
      const gone = watching({ look: { ...nets[state], from: 'loan', lowest: null } });
      expect(words(gone)).toContain('The loan does not hold enough');
      expect(words({ ...gone, language: 'es' })).toContain('El préstamo no tiene suficiente');
    }
    const sent = watching({ look: { ...nets.sent, from: 'loan' } });
    expect(words(sent)).toContain('Nothing left the wallet of the borrower');
    expect(words(sent)).toContain('took it from the collateral');
    const enEspanol = words({ ...sent, language: 'es' });
    expect(enEspanol).toContain('lo tomó de la garantía');
    expect(enEspanol).toContain('no salió nada');
    expect(words({ ...watching({ look }), language: 'es' })).toContain('por encima de 1.05.');
  });

  test('a net that is about to end, or that ended, can be signed again as it was', () => {
    const ending = { ...nets.waiting, owner: NOBODY, secondsLeft: 86_400 };
    const opened = { ...watching({ look: ending }), wallet };
    expect(page(opened).text).toContain('data-action="net-renew"');
    expect(words(opened)).toContain('Both could pay until this one ends, unless you cancel it.');
    expect(words({ ...opened, language: 'es' })).toContain('Las dos podrían pagar hasta que');
    for (const look of [
      { ...nets.expired, owner: NOBODY },
      { ...nets.sent, owner: NOBODY },
    ]) {
      const over = { ...watching({ look }), wallet };
      expect(page(over).text).toContain('data-action="net-renew"');
      expect(words(over)).not.toContain('ends soon');
    }
    // With a week left nobody needs it, and nobody else can sign for that loan.
    const fresh = { ...watching({ look: { ...nets.waiting, owner: NOBODY } }), wallet };
    expect(page(fresh).text).not.toContain('data-action="net-renew"');
    expect(page({ ...opened, wallet: null }).text).not.toContain('data-action="net-renew"');

    const loan = practised().route;
    const market = firstDebt(practised());
    const own = { ...ending, market, limit: WAD_AND_HALF, from: 'loan' } as const;
    const carried = act({ ...practised(), ...watching({ look: own }), wallet }, 'net-renew', '');
    const again = { ...visit(carried, loan), reading: practised().reading };
    expect(again.wish).toMatchObject({ limit: WAD_AND_HALF, from: 'loan' });
    expect(words(again)).toContain('If health falls below 1.50, repay 312.45 USDC with');
    // It is only for the next page, and never more than what is owed by now.
    expect(visit(visit(carried, loan), loan).trial.plan).toBeNull();
    const more = act(
      { ...practised(), ...watching({ look: { ...own, amount: own.amount ** 2n } }) },
      'net-renew',
      '',
    );
    const capped = { ...visit(more, loan), wallet, reading: practised().reading };
    expect(words(capped)).toContain('After No debt');
    expect(act(practised(), 'net-renew', '').carried).toBeNull();
  });

  test('once the first step has paid, the second one waits, and its owner can make it fall again', () => {
    const then = { net: 'second', look: { ...nets.waiting, owner: NOBODY, canFall: true } };
    const first = { ...nets.sent, owner: NOBODY };
    const paid = { ...watching({ look: first, then }), wallet };
    expect(words(paid)).toContain('Second step: Waiting, and watching');
    expect(words(paid)).toContain('Keep this page open');
    expect(page(paid).text).toContain('data-action="fall"');
    expect(page(paid).text).toContain('href="#/net/second"');
    const both = { ...watching({ look: first, then: { net: 'second', look: first } }), wallet };
    expect(page(both).text).not.toContain('data-action="fall"');
    expect(words(both)).not.toContain('Keep this page open');
  });

  test('opens a net from its address, and leaves behind what was going on', () => {
    const next = visit(practised({ work: practising }), { page: 'net', net: 'abc' });
    expect(next.work).toBeNull();
    expect(next.watched).toMatchObject({ net: 'abc', look: null });
    expect(visit(next, { page: 'home' }).watched).toBeNull();
  });

  test('a net that was sent shows the transaction', () => {
    const { text } = page(watching({ look: nets.sent }));
    expect(text).toContain(`https://stellar.expert/explorer/testnet/tx/${'a'.repeat(64)}`);
    expect(words(watching({ look: nets.sent }))).toContain('it was 1.1001');
    const { sent } = nets;
    expect(words(watching({ look: { ...sent, calledOff: true } }))).toContain(
      'It called off the liquidation',
    );
    const later = { ...watching({ look: nets.used }), nets: [{ ...kept, hash: 'abc' }] };
    expect(page(later).text).toContain('/testnet/tx/abc');
  });
});

describe('the landing and the app', () => {
  test('are two places, with one way from one to the other', () => {
    const landing = page(stateAt({ page: 'home' })).text;
    expect(landing).toContain('data-key="site"');
    expect(landing).toContain('href="#/app"');
    // Looking up belongs to the app.
    expect(landing).not.toContain('id="query"');
    for (const route of ['#/app', '#/demo', '#/practice', '#/net/x', '#/example/tower']) {
      const { text } = page(stateAt(parseRoute(route)));
      expect(text).toContain('data-key="workspace"');
      expect(text).toContain('class="tabs"');
    }
    expect(page(stateAt({ page: 'app' })).text).toContain('id="query"');
  });

  test('both start a rescue with one press', () => {
    for (const route of ['#/', '#/app', '#/demo'].map(parseRoute)) {
      expect(page(stateAt(route)).text).toContain('data-action="demo"');
    }
  });

  test('say on which network they are', () => {
    expect(words(stateAt({ page: 'app' }))).toContain('Stellar mainnet. Read only.');
    expect(words(stateAt({ page: 'demo' }))).toContain('Stellar testnet. Test money.');
  });
});

describe('a rescue with one press', () => {
  const at = (demo: Demo) => stateAt({ page: 'demo' }, { demo });

  test('moves the tower when the loan moves', () => {
    const live = (demo: Demo | null) =>
      / live="(\w+)"/.exec(page(stateAt({ page: 'demo' }, { demo })).text)?.[1];
    expect([null, opened, signed, fallen, saved].map(live)).toEqual([
      'none',
      'none',
      'net',
      'caught',
      'paid',
    ]);
  });

  test('says what happened, with a transaction for whoever doubts it', () => {
    const text = words(at({ ...saved, settled: 'eee', at: null }));
    expect(text).toContain('The net saved it 47 seconds from your click');
    expect(text).toContain('Stellar refused all 2 tries.');
    expect(text).toContain('health fell to 1.10');
    expect(text).toContain('It paid 312.45 USDC, and health is 1.26 again.');
    const { text: markup } = page(at({ ...saved, settled: 'eee', at: null }));
    for (const hash of ['fff', 'a'.repeat(64), 'eee']) expect(markup).toContain(`/tx/${hash}`);
    expect(markup).toContain('data-value="blend"');
  });

  test('has nothing to press while it goes on, and can start again when it stops', () => {
    expect(page(at(fallen)).text).not.toContain('data-action="demo"');
    expect(words(at({ ...opened, problem: no }))).toContain('It stopped halfway');
    expect(page(at({ ...opened, problem: no })).text).toContain('data-action="demo"');
    // What was saved stays saved, even if the money could not be given back.
    expect(words(at({ ...saved, problem: no }))).toContain('The net saved it');
  });

  test('goes on while somebody looks at other pages', () => {
    expect(visit(at(fallen), { page: 'home' }).demo).toBe(fallen);
  });
});

test('says which network it reads before the answer comes', () => {
  const reading = (of: string) =>
    words(stateAt({ page: 'overview', of }, { reading: { status: 'reading', of, slow: false } }));
  expect(reading(`testnet/${NOBODY}`)).toContain('Stellar testnet. Test money.');
  expect(reading(NOBODY)).toContain('Stellar mainnet. Read only.');
});

test('draws a loan that no single price can end without calling that no room', () => {
  const dollars = inventedLoan(
    'same',
    { protocol: 'xoxno', account: '' },
    0,
    [{ asset: 'USDC', amount: '7', weight: '0.92', age: 0 }],
    [{ asset: 'USDC', amount: '1', weight: '1', age: 0 }],
  );
  const state = (language: 'en' | 'es') =>
    page({
      ...stateAt({ page: 'loan', of: '1', loan: 'same' }, { reading: ready(only(dollars), '1') }),
      language,
    }).text;
  expect(state('en')).toMatch(/No price&quot;,&quot;note&quot;:&quot;starts it on its own/);
  expect(state('es')).toMatch(/Ningún precio&quot;,&quot;note&quot;:&quot;la inicia por sí solo/);
});

test('compares the room of a loan with what XLM did last year', () => {
  const share = (text: string) => parseWad(text);
  expect(howOften(share('0.15'))).toEqual({ week: [32, 353], month: [150, 332] });
  // A little more than 15% is counted as 16%, because 15% was not enough.
  expect(howOften(share('0.1501')).week).toEqual([30, 353]);
  expect(howOften(share('0.9'))).toEqual({ week: [0, 353], month: [0, 332] });
  const one = words(example('one'));
  expect(one).toMatch(/XLM fell [\d.]+% or more within a week of \d+ days out of 353/);
  expect(words({ ...example('one'), language: 'es' })).toMatch(
    /XLM cayó [\d.]+% o más en la semana siguiente/,
  );
  expect(words(hard('dollars'))).not.toContain('In 2026, XLM');
  // Interest does it too, in the unit that fits.
  expect(one).toMatch(
    /interest alone would bring this loan to liquidation in about \d+ (months|years)\./,
  );
  expect(one).toContain('a year adds 7.40% to the debt and 0.04% to the collateral');
  const withRate = (rate: string) => {
    const loan = inventedLoan(
      'one',
      { protocol: 'xoxno', account: '' },
      0,
      [{ asset: 'XLM', amount: '18000', weight: '0.75', age: 0 }],
      [{ asset: 'USDC', amount: '1600', weight: '1', age: 0 }],
    );
    const rates = { collateral: { XLM: 0n }, debt: { USDC: share(rate) } };
    return words(
      stateAt(
        { page: 'loan', of: '1', loan: 'one' },
        { reading: ready(only({ ...loan, rates }), '1') },
      ),
    );
  };
  expect(withRate('0.2')).toContain('to liquidation in about 8 days.');
  expect(withRate('0.01')).toContain('to liquidation in about 5 months.');
  expect(withRate('0.0015')).toContain('to liquidation in about 3 years.');
  expect(withRate('0')).toContain('would not bring this loan to liquidation within five years');
  for (const { interest } of [en, es]) {
    const said = [
      interest.days(1),
      interest.days(20),
      interest.months(7),
      interest.years(3),
      interest.alone('x'),
      interest.never,
      interest.rates('8%', '3%'),
    ];
    expect(new Set(said).size).toBe(said.length);
  }
  expect([en, es].map(({ history }) => history.never('60.0%'))).toEqual([
    'In 2026, XLM never fell 60.0% within four weeks.',
    'En 2026, XLM nunca cayó 60.0% en cuatro semanas.',
  ]);
});

test('whoever practises sees how far they are', () => {
  const here = (state: State) =>
    /aria-current="step"\s*>\s*([^<]+?)\s*</.exec(page(state).text)?.[1];
  expect(here(stateAt({ page: 'practice' }))).toBe('Open a loan');
  expect(here(practised())).toBe('Sign its net');
  const waiting = { ...watching({ look: nets.waiting }), wallet };
  expect(here(waiting)).toBe('Try to steal');
  const tried = watching({ look: nets.waiting, misuse: { status: 'done', answers: [] } });
  expect(here({ ...tried, wallet })).toBe('Make it fall');
  const sent = { ...watching({ look: nets.sent }), wallet };
  expect(here(sent)).toBe('Give it back');
  expect(here({ ...sent, nets: [{ ...kept, settled: 'eee' }] })).toBeUndefined();
  // For whoever only watches, it is no practice.
  expect(here(watching({ look: nets.waiting }))).toBeUndefined();
});

test('a comparison shows every digit, and says so when it fails', () => {
  expect(words(checked(xoxnoCheck))).toContain('Equal in all 18 decimals. Both from ledger 7');
  expect(words(checked({ ...xoxnoCheck, contract: 1n }))).toContain('Do not rely on our number');
  const exact = words(checked(blendCheck));
  expect(exact).toContain('Borrow 576.7177818 USDC Allowed');
  expect(exact).toContain('Borrow 576.7177819 USDC Refused');
});

test('what the contract said about a plan goes away with the plan', () => {
  const rehearsed = { answer: 'accepted', ledger: 7, code: null } as const;
  const asked = hard('open', { rehearsal: { status: 'done', rehearsed } });
  expect(words(asked)).toContain('The contract would take it');
  expect(input(asked, 'amount', '5').rehearsal).toBeNull();
});

test('only its owner can make health fall, and then the page shows it', () => {
  const waiting = watching({ look: nets.waiting });
  expect(page(waiting).text).not.toContain('data-action="fall"');
  expect(words({ ...waiting, wallet })).toContain('Make it fall');
  const low = watching({ look: { ...nets.waiting, canFall: false } });
  expect(page({ ...low, wallet }).text).not.toContain('data-action="fall"');
  const after = { ...watching({ look: nets.sent }), nets: [{ ...kept, fell: 'fff' }] };
  expect(page(after).text).toContain('/testnet/tx/fff');
  expect(words(after)).toContain('The borrower took collateral out');
});

test('whoever is done practising can give the money back', () => {
  const sent = watching({ look: nets.sent });
  expect(page(sent).text).not.toContain('data-action="settle"');
  expect(words({ ...sent, wallet, nets: [kept] })).toContain('Give the test money back');
  expect(words({ ...sent, wallet, work: { what: 'settle', signing: false } })).toContain(
    'Repaying',
  );
  const back = { ...sent, wallet, nets: [{ ...kept, settled: 'eee' }] };
  expect(page(back).text).not.toContain('data-action="settle"');
  expect(page(back).text).toContain('/testnet/tx/eee');
});

test('a net on Blend says that it works in a liquidation too', () => {
  const look = { ...nets.waiting, stopsAuction: true };
  expect(words(watching({ look }))).toContain('Also in a liquidation');
});

test('a net with half of the amount in it says when that one goes', () => {
  const look = { ...nets.waiting, orElse: [156_225000000000000000n] };
  expect(words(watching({ look }))).toContain('or 156.22 USDC if the wallet holds less');
  expect(words(watching({ look }))).toContain('Pay less, if there is less');
  expect(words(watching({ look: { ...look, holdsLess: true } }))).toContain(
    'so today it would pay 156.22 USDC',
  );
  const sent = { ...nets.sent, orElse: look.orElse };
  expect(words(watching({ look: { ...sent, holdsLess: true } }))).toContain('the wallet held less');
  expect(words(watching({ look: sent }))).toContain('once, and nothing more');
  const spanish = { ...watching({ look: { ...look, holdsLess: true } }), language: 'es' } as const;
  expect(words(spanish)).toContain('así que hoy pagaría 156.22 USDC');
});

test('only its owner can cancel a net, and then the page says so', () => {
  const waiting = watching({ look: nets.waiting });
  expect(page(waiting).text).not.toContain('data-action="cancel"');
  expect(page({ ...waiting, wallet }).text).toContain('data-action="cancel"');
  const after = { ...watching({ look: nets.used }), nets: [{ ...kept, cancelled: 'def' }] };
  expect(words(after)).toContain('Its owner used up the number');
  expect(page(after).text).toContain('/testnet/tx/def');
});
