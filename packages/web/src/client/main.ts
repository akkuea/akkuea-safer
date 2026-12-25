import { act, input, search, visit } from './actions.ts';
import { fetchLoans, LookupError } from './api.ts';
import { DrawingElement } from './drawing-element.ts';
import { exampleLookup } from './example.ts';
import type { Language } from './messages.en.ts';
import { morph } from './morph.ts';
import { EXAMPLE, parseRoute, subjectOf } from './route.ts';
import { noTrial, type State } from './state.ts';
import { page } from './views/shell.ts';

/** When to say that a read takes longer than it should. */
const SLOW = 8_000;
/** How often the page updates how old everything is. */
const TICK = 10_000;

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

let state: State = {
  route: parseRoute(location.hash),
  language: firstLanguage(),
  dark: firstTheme(),
  now: seconds(),
  reading: null,
  search: { text: '', invalid: false },
  fall: 0,
  trial: noTrial,
  scenario: {},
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

function open(): void {
  update(visit(state, parseRoute(location.hash)));
  showTop();
  const of = subjectOf(state.route);
  if (of !== null && state.reading?.of !== of) void read(of);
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

addEventListener('hashchange', open);
setInterval(() => {
  if (!document.hidden) update({ ...state, now: seconds() });
}, TICK);

customElements.define('safer-drawing', DrawingElement);
open();
