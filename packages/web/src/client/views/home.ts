import { percent } from '../format.ts';
import { html, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import { EXAMPLE, hrefOf } from '../route.ts';
import { messagesOf, type State } from '../state.ts';
import { drawing, figures, icon, slider } from './parts.ts';

/** Four whole layers, for the loan on the start page. */
const HERO_ROOM = 200;

export function home(state: State): Html {
  const m = messagesOf(state);
  const t = m.home;
  const left = HERO_ROOM - state.fall;
  const room = percent(BigInt(left) * 10n ** 15n);
  return html`<div class="wrap hero">
      <div class="hero-words">
        <h1 tabindex="-1">${t.title}</h1>
        <p class="lead">${t.lead}</p>
        ${lookUpForm(m, state.search)}
        <p class="small soft">
          ${t.noWallet} <a href="${hrefOf({ page: 'overview', of: EXAMPLE })}">${t.example}</a>
        </p>
      </div>
      <section class="demo">
        ${drawing(
          {
            kind: 'hero',
            stack: { now: left / 1000, was: HERO_ROOM / 1000 },
            now: {
              value: room,
              note:
                left === 0
                  ? m.drawing.nothing
                  : state.fall > 0
                    ? m.drawing.still
                    : m.drawing.ofRoom,
            },
            line: m.drawing.startsHere,
            alt: t.demoAlt(room),
          },
          'hero',
        )}
        ${slider({
          id: 'fall',
          label: t.fall,
          value: percent(BigInt(state.fall) * 10n ** 15n),
          min: 0,
          max: HERO_ROOM,
          step: 5,
          at: state.fall,
        })}
        <p class="small soft">${t.demo}</p>
      </section>
    </div>
    <div class="wrap">
      <section class="chapter first">
        <h2>${t.net}</h2>
        <div class="column">
          <p class="soft">${t.netText}</p>
          <ul class="three">
            ${t.netParts.map(
              ([title = '', text = '']) =>
                html`<li>
                  <h3>${title}</h3>
                  <p class="soft">${text}</p>
                </li>`,
            )}
          </ul>
          <div class="buttons">
            <a class="button main" href="${hrefOf({ page: 'practice' })}">${t.netTry}</a>
          </div>
        </div>
      </section>
      <section class="chapter">
        <h2>${t.steps}</h2>
        <ul class="three">
          ${(
            [
              ['look', m.nav.lookUp, t.lookUp],
              ['mix', t.test, t.testText],
              ['layers', t.plan, t.planText],
            ] as const
          ).map(
            ([name, title, text]) =>
              html`<li>
                ${icon(name)}
                <h3>${title}</h3>
                <p class="soft">${text}</p>
              </li>`,
          )}
        </ul>
      </section>
      <section class="chapter">
        <h2>${t.contracts}</h2>
        <div class="column">
          <p class="soft">${t.contractsText}</p>
          ${protocols(m)}
        </div>
      </section>
      <section class="chapter">
        <h2>${t.compared}</h2>
        <div class="column">
          ${figures([
            [t.comparedMainnet, '37 / 37', t.comparedMainnetOn],
            [t.comparedTestnet, '40 / 40', t.comparedOn],
          ])}
          <p class="soft">
            ${t.comparedText} <a href="${hrefOf({ page: 'method' })}">${t.seeMethod}</a>
          </p>
        </div>
      </section>
      <section class="chapter">
        <h2>${t.limits}</h2>
        ${limits(m)}
      </section>
    </div>`;
}

export function lookUpForm(m: Messages, { text, invalid }: State['search']): Html {
  return html`<form class="look-up" data-action="look-up" novalidate>
    <label for="query">${m.look.label}</label>
    <div class="look-up-row">
      <div class="field ${invalid && 'invalid'}">
        <input
          id="query"
          class="number"
          type="text"
          data-input="query"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          placeholder="G…"
          aria-describedby="query-error"
          aria-invalid="${invalid ? 'true' : 'false'}"
          value="${text}"
        />
      </div>
      <button type="submit" class="button main">${m.look.button}</button>
    </div>
    <p class="error" id="query-error" role="alert">${invalid && m.look.invalid}</p>
  </form>`;
}

export function protocols({ protocols: t }: Messages): Html {
  const facts = (list: readonly (readonly [string, string])[]) =>
    html`<dl class="facts">
      ${list.map(
        ([name, text]) =>
          html`<div>
            <dt>${name}</dt>
            <dd>${text}</dd>
          </div>`,
      )}
    </dl>`;
  return html`<div class="protocols">
    <section class="panel">
      <h3>XOXNO</h3>
      ${facts([
        [t.health, t.xoxno.health],
        [t.prices, t.xoxno.prices],
        [t.lookUpBy, t.xoxno.lookUpBy],
      ])}
    </section>
    <section class="panel">
      <h3>Blend v2.1</h3>
      ${facts([
        [t.health, t.blend.health],
        [t.prices, t.blend.prices],
        [t.newLoans, t.blend.newLoans],
      ])}
    </section>
  </div>`;
}

export const reasons = (list: readonly (readonly string[])[]): Html =>
  html`<ul class="reasons">
    ${list.map(
      ([title = '', text = '']) =>
        html`<li><strong>${title}</strong><span class="soft">${text}</span></li>`,
    )}
  </ul>`;

export const limits = (m: Messages): Html => reasons(m.limits);
