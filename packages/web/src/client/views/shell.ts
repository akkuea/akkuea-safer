import type { Failure, Loan } from '../../shared/loans.ts';
import { percent } from '../format.ts';
import { html, trusted, type Child, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import { levelOf, triggers } from '../risk.ts';
import { EXAMPLE, hrefOf, splitSubject, subjectOf, type Route, type Subject } from '../route.ts';
import { BLEND, messagesOf, shownOf, titleOf, type Shown, type State } from '../state.ts';
import { demoPage } from './demo.ts';
import { footer } from './footer.ts';
import { home, lookUpForm, reasons } from './home.ts';
import { loanPage, unpricedPage } from './loan.ts';
import { method } from './method.ts';
import { netPage } from './net.ts';
import { overview } from './overview.ts';
import { icon, levelMark, notice, outLink } from './parts.ts';
import { practice } from './practice.ts';
import { movable, scenario } from './scenario.ts';
import { start } from './start.ts';
import { towerLoading, towerPage, towersOf } from './tower.ts';

/** Akkuea's mark, redrawn from its logo. */
const LOGO = trusted(
  `<svg viewBox="228 255 568 586" aria-hidden="true"><path d="M505 255h14v55h-14zM364 310h296v20H364z"/><path fill-rule="evenodd" d="M380 330h264v70H380zM446 347v36h36v-36zM542 347v36h36v-36zM380 490h264v70H380zM446 507v36h36v-36zM542 507v36h36v-36zM380 570h264v70H380zM446 587v36h36v-36zM542 587v36h36v-36zM380 650h264v70H380zM446 667v36h36v-36zM542 667v36h36v-36zM380 730h264v70H540v-38q0-17-28-17t-28 17v38H380z"/><path opacity=".5" d="M380 410h264v70H380z"/><rect x="228" y="815" width="568" height="26" rx="13"/></svg>`,
);

/** On the site it leads to the top of it, and in the app to where that starts. */
const brand = (page: 'home' | 'app') =>
  html`<a class="brand" href="${hrefOf({ page })}">${LOGO}<span>Akkuea Safer</span></a>`;

/** After this, a page that nobody read again says how old it is. */
const OLD_READ = 5 * 60;

/** The whole page for a state. */
export function page(state: State): Html {
  const m = messagesOf(state);
  const content = contentOf(state);
  return html`<a class="skip" href="#content" data-action="skip">${m.nav.skip}</a>${content}`;
}

/** The pages that are not about somebody's loans. */
function placeOf(state: State, page: Exclude<Route, { of: Subject }>['page']): Html {
  switch (page) {
    case 'home':
      return site(state, home(state), true);
    case 'method':
      return site(state, method(state));
    case 'app':
      return workspace(state, null, start(state));
    case 'demo':
      return workspace(state, null, demoPage(state), true);
    case 'practice':
      return workspace(state, null, practice(state));
    case 'net':
      return workspace(state, null, netPage(state));
  }
}

function contentOf(state: State): Html {
  const { route, reading } = state;
  if (!('of' in route)) return placeOf(state, route.page);
  if (reading?.status === 'failed') return workspace(state, null, failed(state, reading.failure));
  const shown = shownOf(state);
  if (shown?.of !== route.of) {
    return route.page === 'tower'
      ? workspace(state, null, towerLoading(state), true)
      : workspace(state, null, loading(state));
  }
  if (shown.lookup.loans.length === 0) return workspace(state, null, nothing(state));
  if (route.page === 'tower') {
    const towers = towersOf(shown);
    const loan = towers.find(({ id }) => id === route.loan) ?? towers[0];
    // Without a debt, or without a price, there is nothing to build.
    if (loan) return workspace(state, shown, towerPage(state, shown, loan), true);
  }
  return workspace(state, shown, html`${banners(shown)}${loansPage(state, shown)}`);
}

function loansPage(state: State, shown: Shown): Html {
  const { route, scenario: changes } = state;
  if (route.page === 'scenario' && movable(shown).length > 0) return scenario(shown, changes);
  const loan = openLoan(route, shown);
  if (!loan) return overview(shown);
  return loan.status === 'valued' ? loanPage(shown, loan, state) : unpricedPage(shown, loan);
}

const openLoan = (route: Route, { lookup }: Shown): Loan | undefined =>
  route.page === 'loan' ? lookup.loans.find(({ id }) => id === route.loan) : undefined;

const switches = (state: State): Html => {
  const { nav } = messagesOf(state);
  return html`<div class="switches">
    <button
      type="button"
      class="quiet"
      data-action="language"
      lang="${state.language === 'es' ? 'en' : 'es'}"
      aria-label="${nav.languageLabel}"
    >
      <span class="long">${nav.language}</span><span class="short">${nav.languageShort}</span>
    </button>
    <button
      type="button"
      class="quiet square"
      data-action="theme"
      aria-label="${state.dark ? nav.light : nav.dark}"
    >
      ${icon(state.dark ? 'sun' : 'moon')}
    </button>
  </div>`;
};

/** The pages that say what Safer is, with one way into the app. */
const site = (state: State, content: Html, isTower = false): Html => {
  const m = messagesOf(state);
  return html`<div class="site ${isTower && 'with-tower'}" data-key="site">
    <header class="wrap site-head">
      ${brand('home')}
      <nav aria-label="${m.nav.sections}">
        <a class="quiet" href="${hrefOf({ page: 'method' })}">${m.nav.method}</a>
        ${switches(state)}
        <a class="button main" href="${hrefOf({ page: 'app' })}"
          ><span class="long">${m.nav.open}</span><span class="short">${m.nav.openShort}</span></a
        >
      </nav>
    </header>
    <main id="content" data-key="${isTower ? 'tower' : state.route.page}">${content}</main>
    <footer class="wrap foot">${footer(m)}</footer>
  </div>`;
};

/** The pages that only exist on testnet. */
const PRACTICE: readonly Route['page'][] = ['demo', 'practice', 'net'];

/** The app: navigation at the side, or at the bottom of a phone. A `stage` fills all of the page. */
function workspace(state: State, shown: Shown | null, content: Html, isStage = false): Html {
  const m = messagesOf(state);
  const { route } = state;
  const of = subjectOf(route);
  const links: readonly (readonly [Route, Parameters<typeof icon>[0], string])[] = [
    [{ page: 'app' }, 'look', m.nav.lookUp],
    ...(of === null ? [] : [[{ page: 'overview', of }, 'layers', m.nav.overview] as const]),
    ...(of !== null && shown && movable(shown).length > 0
      ? [[{ page: 'scenario', of }, 'mix', m.nav.scenario] as const]
      : []),
    [{ page: 'demo' }, 'play', m.nav.demo],
    ...(of === null ? [[{ page: 'practice' }, 'rule', m.nav.practice] as const] : []),
  ];
  const nav = links.map(
    ([to, name, text]) =>
      html`<a href="${hrefOf(to)}" ${to.page === route.page && trusted('aria-current="page"')}
        >${icon(name)}<span>${text}</span></a
      >`,
  );
  const place = m.nav.readOnly(PRACTICE.includes(route.page) ? 'testnet' : 'mainnet');
  const loan = shown ? openLoan(route, shown) : undefined;
  return html`<div class="workspace" data-key="workspace">
    <aside class="rail">
      ${brand('app')}
      <nav aria-label="${m.nav.sections}">${nav}</nav>
      ${shown && loanList(shown, route)}
      <div class="rail-end">
        <p class="tiny soft">${shown ? m.nav.readOnly(shown.lookup.network) : place}</p>
        ${switches(state)}
      </div>
    </aside>
    <div>
      <header class="top">
        ${brand('app')}
        <p class="whose">
          ${
            of === null
              ? html`<span>${place}</span>`
              : html`<span>${loan && shown ? titleOf(shown, loan) : whose(m, of)}</span>
                  <span class="tiny" role="status">${freshness(m, shown)}</span>`
          }
        </p>
        ${
          shown &&
          !shown.isExample &&
          html`<button
            type="button"
            class="button square"
            data-action="read-again"
            aria-label="${m.nav.readAgain}"
            ${shown.again === 'reading' && trusted('disabled')}
          >
            ${icon('again')}
          </button>`
        }
        <div class="top-switches">${switches(state)}</div>
      </header>
      <main
        id="content"
        class="page ${isStage && 'bleed'}"
        data-key="${route.page === 'tower' ? 'tower' : hrefOf(route)}"
      >
        ${content}
        <footer class="foot">${footer(m)}</footer>
      </main>
    </div>
    <nav class="tabs" aria-label="${m.nav.sections}">${nav}</nav>
  </div>`;
}

const whose = (m: Messages, subject: string): string => {
  if (subject === EXAMPLE) return m.example.own;
  const { query: of } = splitSubject(subject);
  return of.length > 12 ? `${of.slice(0, 6)}…${of.slice(-6)}` : m.source.xoxno(of);
};

function freshness(m: Messages, shown: Shown | null): string {
  if (!shown || shown.again === 'reading') return m.freshness.reading;
  if (shown.isExample) return m.example.title;
  const ago = m.ago(shown.elapsed);
  if (shown.again === 'failed') return m.freshness.offline(ago);
  return shown.elapsed < 5 ? m.freshness.now : m.freshness.read(ago);
}

function loanList(shown: Shown, route: Route): Html {
  const { m, of, lookup } = shown;
  return html`<nav aria-label="${m.nav.loans}">
    <h2>${m.nav.loans}</h2>
    ${lookup.loans.map((loan) => {
      const level = loan.status === 'valued' ? levelOf(loan) : 'unsure';
      const [nearest] = loan.status === 'valued' ? triggers(loan) : [];
      const here = 'loan' in route && route.loan === loan.id;
      // From one tower to another, and from one page of numbers to the next.
      const page = route.page === 'tower' ? 'tower' : 'loan';
      return html`<a
        href="${hrefOf({ page, of, loan: loan.id })}"
        ${here && trusted('aria-current="page"')}
        >${levelMark(level)}<span>${titleOf(shown, loan)}</span
        ><span class="hidden">${m.level[level]}</span
        ><span class="number">${nearest && percent(nearest.distance)}</span></a
      >`;
    })}
  </nav>`;
}

function banners({ m, isExample, again, elapsed }: Shown): Html[] {
  if (isExample) return [notice(m.example.title, m.example.text)];
  const ago = m.ago(elapsed);
  if (again === 'failed') {
    return [notice(m.freshness.offlineTitle, m.freshness.offlineText(ago), 'warning')];
  }
  return elapsed > OLD_READ
    ? [notice(m.freshness.staleTitle(ago), m.freshness.staleText, 'warning')]
    : [];
}

function loading(state: State): Html {
  const { loading: t } = messagesOf(state);
  const slow = state.reading?.status === 'reading' && state.reading.slow;
  const block = (kind: string) => html`<div class="skeleton ${kind}"></div>`;
  return html`<div class="head" role="status">
      <h1 tabindex="-1">${t.title}</h1>
      <p class="lead">${t.lead}</p>
      ${slow && html`<p>${t.slow}</p>`}
    </div>
    <div aria-hidden="true" class="column">
      ${block('low')}
      <div class="two">${block('tall')}${block('tall')}</div>
    </div>`;
}

function failed(state: State, failure: Failure): Html {
  const m = messagesOf(state);
  const t = m.failed;
  const [title, text] = {
    invalid: [t.invalid, t.invalidText],
    busy: [t.busy, t.busyText],
    unreachable: [t.unreachable, t.unreachableText],
  }[failure];
  return html`<div class="page-title">
    <h1 tabindex="-1">${title}</h1>
    <p class="lead">${text}</p>
    ${
      failure === 'invalid'
        ? lookUpForm(m, state.search)
        : html`<div class="buttons">
            <button type="button" class="button main" data-action="read-again">
              ${icon('again')} ${t.again}
            </button>
            ${outLink('https://xoxno.com/', 'XOXNO')} ${outLink(BLEND, 'Blend')}
          </div>`
    }
  </div>`;
}

function nothing(state: State): Html {
  const m = messagesOf(state);
  const list: Child = reasons(m.nothing.reasons);
  return html`<div class="page-title">
    <h1 tabindex="-1">${m.nothing.title}</h1>
    <p class="lead">${m.nothing.lead}</p>
    ${list}
    <div class="buttons">${outLink(BLEND, m.nothing.openBlend)}</div>
    ${lookUpForm(m, state.search)}
  </div>`;
}
