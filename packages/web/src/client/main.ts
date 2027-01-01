import { stringify, parse } from '../shared/json.ts';
import type { Lookup, ValuedLoan } from '../shared/loans.ts';
import { loanIdFrom, type NetLook, type Protocol } from '../shared/testnet.ts';
import { act, input, openLoan, search, visit } from './actions.ts';
import { ask, checkLoan, fetchLoans, LookupError, rehearse } from './api.ts';
import { demoOf, isGoing, runDemo, withNet } from './demo.ts';
import { DrawingElement } from './drawing-element.ts';
import { exampleLookup } from './example.ts';
import type { Language } from './messages.en.ts';
import { morph } from './morph.ts';
import { planIn } from './risk.ts';
import { EXAMPLE, hrefOf, onTestnet, parseRoute, splitSubject, subjectOf } from './route.ts';
import { calm, nameOf, noTrial, type Stage, type State, type Watched } from './state.ts';
import {
  cancelNet,
  change,
  copyOf,
  isOver,
  lacksFor,
  loanOf,
  openPractice,
  paidBy,
  payNow,
  problemOf,
  signAhead,
  signerOf,
  stepsOf,
  type KeptNet,
  type StepDone,
} from './testnet.ts';
import { TowerElement } from './tower-element.ts';
import { page } from './views/shell.ts';
import type { Signer } from './wallet.ts';

/** When to say that a read takes longer than it should. */
const SLOW = 8_000;
/** How often the page updates how old everything is. */
const TICK = 10_000;
/** How often to look at the loan of a safety net. The page promises this. */
const LOOK = 15_000;
/** The most safety nets to remember. */
const MOST_NETS = 20;

const root = document.querySelector('#app') ?? document.body;
const seconds = () => Math.floor(Date.now() / 1000);

/** What people chose stays in their browser. It can be off, and then every visit starts fresh. */
const remember = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(`safer-${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(`safer-${key}`, value);
    } catch {
      // Nothing depends on it.
    }
  },
};

function firstLanguage(): Language {
  const chosen = remember.get('language');
  if (chosen === 'en' || chosen === 'es') return chosen;
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

function firstTheme(): boolean {
  const chosen = remember.get('theme');
  return chosen === null ? !matchMedia('(prefers-color-scheme: light)').matches : chosen === 'dark';
}

function rememberedNets(): readonly KeptNet[] {
  try {
    const kept = parse(remember.get('nets') ?? '[]');
    return Array.isArray(kept) ? (kept as KeptNet[]) : [];
  } catch {
    return [];
  }
}

let state: State = {
  route: parseRoute(location.hash),
  language: firstLanguage(),
  dark: firstTheme(),
  now: seconds(),
  reading: null,
  search: { text: '', invalid: false },
  trial: noTrial,
  scenario: {},
  ...calm,
  nets: rememberedNets(),
};

function update(next: State): void {
  state = next;
  document.documentElement.lang = state.language;
  document.documentElement.dataset['theme'] = state.dark ? 'dark' : 'light';
  morph(root, page(state));
}

/** Focus goes to the title of a new page, so that a screen reader starts there. */
function showTop(): void {
  scrollTo(0, 0);
  document.querySelector('h1')?.focus({ preventScroll: true });
}

/** Counts reads, so that a late answer to an old question is dropped. */
let question = 0;

async function read(of: string): Promise<void> {
  const mine = ++question;
  if (of === EXAMPLE) {
    const readAt = seconds();
    const lookup = exampleLookup(readAt);
    update({ ...state, reading: { status: 'ready', of, lookup, readAt, again: 'no' } });
    return;
  }
  const { reading } = state;
  const earlier = reading?.status === 'ready' && reading.of === of ? reading : null;
  update({
    ...state,
    reading: earlier ? { ...earlier, again: 'reading' } : { status: 'reading', of, slow: false },
  });
  const slow = setTimeout(() => {
    if (mine === question && state.reading?.status === 'reading') {
      update({ ...state, reading: { ...state.reading, slow: true } });
    }
  }, SLOW);
  try {
    const lookup = await fetchLoans(of);
    if (mine !== question) return;
    const now = seconds();
    update({ ...state, now, reading: { status: 'ready', of, lookup, readAt: now, again: 'no' } });
    if (!earlier) showTop();
  } catch (error) {
    if (mine !== question) return;
    const failure = error instanceof LookupError ? error.failure : 'unreachable';
    // What was read before is worth more than nothing, as long as it says how old it is.
    update({
      ...state,
      now: seconds(),
      reading: earlier ? { ...earlier, again: 'failed' } : { status: 'failed', of, failure },
    });
  } finally {
    clearTimeout(slow);
  }
}

// ---------- testnet ----------

/** Signs for whoever is here. It stays out of the state, which only knows its address. */
let signer: Signer | null = null;

async function connect(kind: Signer['kind']): Promise<Signer> {
  signer = await signerOf(kind);
  remember.set('wallet', kind);
  update({ ...state, wallet: { kind, address: signer.address } });
  return signer;
}

async function practise(kind: Signer['kind'], protocol: 'xoxno' | 'blend'): Promise<void> {
  const base = { what: 'practice', protocol, done: [], signing: false } as const;
  const like = state.route.page === 'practice' ? state.route.like : undefined;
  update({ ...state, work: base });
  try {
    const by = await connect(kind);
    const tell = (done: readonly StepDone[], signing: boolean) => {
      update({ ...state, work: { ...base, done, signing } });
    };
    const loan = await openPractice(by, protocol, tell, undefined, undefined, like && copyOf(like));
    if (state.route.page === 'practice') {
      location.hash = hrefOf({ page: 'loan', of: onTestnet(by.address), loan });
    }
  } catch (error) {
    const done = state.work?.what === 'practice' ? state.work.done : [];
    update({ ...state, work: { ...base, done, problem: problemOf(error) } });
  }
}

/** Does a whole rescue, and shows it on its page. Another press while it goes on only leads there. */
async function demonstrate(protocol: Protocol): Promise<void> {
  location.hash = hrefOf({ page: 'demo' });
  if (isGoing(state.demo)) return;
  const starting = demoOf(protocol);
  update({ ...state, demo: starting });
  try {
    const by = await connect('practice');
    await runDemo(by, protocol, (demo) => {
      update({ ...state, demo });
      if (demo.net && demo.net !== state.nets[0]) keep(withNet(state.nets, demo.net));
    });
  } catch (error) {
    update({ ...state, demo: { ...starting, problem: problemOf(error) } });
  }
  // The loan is not what it was.
  update({ ...state, reading: null });
}

/** Pays the plan of the loan on screen now, or signs it for later. */
async function carryOut(what: 'pay' | 'net' | 'reserve'): Promise<void> {
  const loan = openLoan(state);
  const plan = loan && planIn(loan.position, state.trial.plan);
  if (!loan || !plan || !signer) return;
  const { wish } = state;
  const of = subjectOf(state.route);
  const tell = () => {
    update({ ...state, work: { what, signing: true } });
  };
  update({ ...state, work: { what, signing: false } });
  try {
    if (what === 'reserve') {
      // It adds what the loan lacks to pay by itself, and keeps the plan as it was.
      await payNow(signer, loan, { ...plan, kind: 'add', amount: lacksFor(loan, plan) }, tell);
      if (of !== null && subjectOf(state.route) === of) await read(of);
      update({ ...state, trial: { ...noTrial, plan }, work: null });
      return;
    }
    if (what === 'pay') {
      const hash = await payNow(signer, loan, plan, tell);
      if (of !== null && subjectOf(state.route) === of) await read(of);
      update({ ...state, trial: noTrial, work: { what, signing: false, hash } });
      return;
    }
    const asset = [...loan.position.debt].find(({ market }) => market === plan.market)?.asset ?? '';
    const signed: KeptNet[] = [];
    for (const { limit, amount } of stepsOf({ amount: paidBy(loan, plan, wish) }, wish)) {
      // A wallet that holds less pays the first step alone, so there is nothing to halve again.
      const how = { limit, days: wish.days, half: wish.half && !wish.twice, from: wish.from };
      signed.push({
        net: await signAhead(signer, loan, { ...plan, amount }, how, tell),
        owner: signer.address,
        loan: loan.id,
        limit,
        amount,
        asset: nameOf(loan, asset),
      });
    }
    const [first, second] = signed;
    if (!first) return;
    const pair = second && { then: second.net };
    keep([{ ...first, ...pair }, ...(second ? [second] : []), ...state.nets]);
    location.hash = hrefOf({ page: 'net', net: first.net, ...pair });
  } catch (error) {
    update({ ...state, work: { what, signing: false, problem: problemOf(error) } });
  }
}

function keep(nets: readonly KeptNet[]): void {
  update({ ...state, nets: nets.slice(0, MOST_NETS) });
  remember.set('nets', stringify(state.nets));
}

/** Looks at the safety net on screen. The server sends it when it is time. */
async function look(): Promise<void> {
  const { watched } = state;
  if (!watched) return;
  const { net, then } = watched;
  const isDone = (seen: NetLook | null | undefined) => !!seen && isOver(seen);
  if (isDone(watched.look) && (!then || isDone(then.look))) return;
  const isHere = () => state.watched?.net === net;
  update({ ...state, watched: { ...watched, busy: true } });
  try {
    const lookAt = async (one: string) => {
      const found = await ask({ do: 'look', net: one });
      const { hash } = found;
      if (hash !== undefined)
        keep(state.nets.map((kept) => (kept.net === one ? { ...kept, hash } : kept)));
      return found;
    };
    const old = watched.look;
    const seen = old && isOver(old) ? old : await lookAt(net);
    // Never both at once, so that the second step sees what the first one did.
    const next = then && !isDone(then.look) ? await lookAt(then.net) : then?.look;
    const { watched: open } = state;
    if (!open || !isHere()) return;
    const now = seconds();
    update({
      ...state,
      now,
      ...((seen.state === 'sent' || next?.state === 'sent') && { reading: null }),
      watched: {
        ...open,
        look: seen,
        then: then && { ...then, look: next ?? null },
        lookedAt: now,
        busy: false,
        problem: null,
      },
    });
  } catch (error) {
    const { watched: open } = state;
    if (open && isHere())
      update({ ...state, watched: { ...open, busy: false, problem: problemOf(error) } });
  }
}

/** Asks the contract of the loan on screen, and says how long that took. */
async function check(): Promise<void> {
  const loan = openLoan(state);
  const { reading, route } = state;
  if (!loan || reading?.status !== 'ready') return;
  const begin = performance.now();
  update({ ...state, check: { status: 'busy' } });
  const checking = await checkLoan(whichLoan(loan, reading)).then(
    (seen) => ({ status: 'done', check: seen, took: performance.now() - begin }) as const,
    (error: unknown) =>
      ({
        status: 'failed',
        failure: error instanceof LookupError ? error.failure : 'unreachable',
      }) as const,
  );
  if (state.route === route) update({ ...state, check: checking });
}

/** Cancels the safety net on screen, which only its owner can. */
async function cancel(): Promise<void> {
  const { watched } = state;
  if (!watched || !signer) return;
  const { net } = watched;
  const what = 'cancel';
  update({ ...state, work: { what, signing: false } });
  try {
    const cancelled = await cancelNet(signer, net, () => {
      update({ ...state, work: { what, signing: true } });
    });
    keep(state.nets.map((kept) => (kept.net === net ? { ...kept, cancelled } : kept)));
    update({ ...state, work: null });
    await look();
  } catch (error) {
    update({ ...state, work: { what, signing: false, problem: problemOf(error) } });
  }
}

/** Tries to use the signature on screen for something else, and shows what Stellar says. */
async function misuse(): Promise<void> {
  const { watched } = state;
  if (!watched) return;
  const { net } = watched;
  const show = (found: Watched['misuse']) => {
    const { watched: open } = state;
    if (open?.net === net) update({ ...state, watched: { ...open, misuse: found } });
  };
  show({ status: 'busy' });
  show(
    await ask({ do: 'misuse', net }).then(
      (answers) => ({ status: 'done', answers }) as const,
      (error: unknown) => ({ status: 'failed', problem: problemOf(error) }) as const,
    ),
  );
}

/** Brings the health of the loan on screen down and looks at what its safety net does, or repays it all. */
async function changeLoan(what: 'fall' | 'settle'): Promise<void> {
  const { watched } = state;
  if (!watched?.look || !signer) return;
  const loan = loanIdFrom(watched.look.loan);
  const { net } = watched;
  update({ ...state, work: { what, signing: false } });
  try {
    const hash = await change(signer, what, loan, () => {
      update({ ...state, work: { what, signing: true } });
    });
    const done = what === 'fall' ? { fell: hash } : { settled: hash };
    keep(state.nets.map((kept) => (kept.net === net ? { ...kept, ...done } : kept)));
    // The loan is not what it was, so whoever goes back to its page has to see it read again.
    update({ ...state, reading: null, work: { what, signing: false, hash } });
    await look();
  } catch (error) {
    update({ ...state, work: { what, signing: false, problem: problemOf(error) } });
  }
}

/** Asks the contract what it would say to the plan on screen. */
async function rehearsePlan(): Promise<void> {
  const loan = openLoan(state);
  const { reading, route, trial } = state;
  const plan = loan && planIn(loan.position, trial.plan);
  if (!loan || !plan || reading?.status !== 'ready') return;
  const { kind, market, amount } = plan;
  update({ ...state, rehearsal: { status: 'busy' } });
  const rehearsal = await rehearse({ ...whichLoan(loan, reading), kind, market, amount }).then(
    (rehearsed) => ({ status: 'done', rehearsed }) as const,
    () => ({ status: 'failed' }) as const,
  );
  if (state.route === route && state.trial === trial) update({ ...state, rehearsal });
}

const whichLoan = (loan: ValuedLoan, { of, lookup }: { of: string; lookup: Lookup }) => {
  const { query } = splitSubject(of);
  return {
    network: lookup.network,
    loan: loanOf(loan),
    owner: /^\d+$/.test(query) ? null : query,
  };
};

const commandFor = ({ net, then }: Watched) =>
  `bun safer watch ${net}${then ? ` ${then.net}` : ''}`;

async function copyNet(what: string): Promise<void> {
  const { watched } = state;
  if (!watched) return;
  const copied = what === 'command' ? 'command' : 'address';
  await navigator.clipboard.writeText(copied === 'command' ? commandFor(watched) : location.href);
  update({ ...state, watched: { ...watched, copied } });
}

/** What needs more than a new state. */
const deeds: Readonly<Record<string, (value: string) => Promise<unknown>>> = {
  demo: (value) => demonstrate(value === 'blend' ? 'blend' : 'xoxno'),
  practice: (value) => {
    const [kind, protocol] = value.split(' ');
    return practise(
      kind === 'varial' ? 'varial' : 'practice',
      protocol === 'blend' ? 'blend' : 'xoxno',
    );
  },
  connect: () =>
    connect('varial').catch((error: unknown) => {
      update({ ...state, work: { what: 'net', signing: false, problem: problemOf(error) } });
    }),
  pay: () => carryOut('pay'),
  'sign-net': () => carryOut('net'),
  'add-reserve': () => carryOut('reserve'),
  look,
  check,
  cancel,
  misuse,
  fall: () => changeLoan('fall'),
  settle: () => changeLoan('settle'),
  'net-renew': () => {
    const look = state.watched?.look;
    update(act(state, 'net-renew', ''));
    if (look) location.hash = hrefOf({ page: 'loan', of: onTestnet(look.owner), loan: look.loan });
    return Promise.resolve();
  },
  rehearse: rehearsePlan,
  'copy-net': copyNet,
};

function open(): void {
  update(visit(state, parseRoute(location.hash)));
  showTop();
  const of = subjectOf(state.route);
  if (of !== null && state.reading?.of !== of) void read(of);
  void look();
}

root.addEventListener('click', (event) => {
  const button = event.target instanceof Element && event.target.closest('[data-action]');
  if (!(button instanceof HTMLElement) || button instanceof HTMLFormElement) return;
  const { action = '', value = '' } = button.dataset;
  if (action === 'skip') {
    // The hash is the page, so the usual link to an anchor would leave it.
    event.preventDefault();
    document.querySelector('h1')?.focus();
    return;
  }
  if (action === 'read-again') {
    const of = subjectOf(state.route);
    if (of !== null) void read(of);
    return;
  }
  if (action === 'tower') {
    const tower = document.querySelector('safer-tower');
    if (tower instanceof TowerElement) tower.press(value);
    if (value !== 'sound') tower?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  const deed = deeds[action];
  if (deed) {
    void deed(value);
    return;
  }
  update(act(state, action, value));
  if (action === 'language') remember.set('language', state.language);
  if (action === 'theme') remember.set('theme', state.dark ? 'dark' : 'light');
});

root.addEventListener('input', (event) => {
  const { target } = event;
  if (!(target instanceof HTMLInputElement)) return;
  const field = target.dataset['input'];
  if (field !== undefined) update(input(state, field, target.value));
});

// Leaving a field shows the amount that the page understood.
root.addEventListener('focusout', () => {
  queueMicrotask(() => {
    update(state);
  });
});

root.addEventListener('submit', (event) => {
  event.preventDefault();
  const found = search(state);
  update(found.state);
  if (found.to === undefined) document.querySelector<HTMLInputElement>('#query')?.focus();
  else if (found.to === location.hash) open();
  else location.hash = found.to;
});

root.addEventListener('stage', (event) => {
  // Written by the tower, in the same bundle.
  update({ ...state, stage: (event as CustomEvent<Stage>).detail });
});

addEventListener('hashchange', open);
setInterval(() => {
  if (!document.hidden) update({ ...state, now: seconds() });
}, TICK);

setInterval(() => {
  if (state.watched && !state.watched.busy) void look();
}, LOOK);

customElements.define('safer-drawing', DrawingElement);
customElements.define('safer-tower', TowerElement);
open();
// Whoever practised here before can go on signing. Varial would ask, so it waits for a press.
if (remember.get('wallet') === 'practice') void connect('practice').catch(() => undefined);
