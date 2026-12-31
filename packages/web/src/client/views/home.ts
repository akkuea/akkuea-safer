import { html, trusted, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import { hrefOf } from '../route.ts';
import { startLoan } from '../example.ts';
import { fallOf } from '../fall.ts';
import { messagesOf, type State } from '../state.ts';
import { demoButton } from './practice.ts';
import { stage } from './tower.ts';

/** The page goes down like a price: from the tower on top to the bottom of the sea. */
export function home(state: State): Html {
  const m = messagesOf(state);
  const t = m.home;
  const loan = startLoan();
  return html`${stage(state, {
      fall: fallOf(loan),
      words: html`<p class="lead">${m.tower.lead}</p>
        <div class="column close">
          <div class="buttons">
            ${demoButton(m.demo.watch)}
            <a class="button" href="${hrefOf({ page: 'app' })}">${m.nav.open}</a>
          </div>
          <p class="small soft">${t.oneClick}</p>
        </div>
        <p class="small strong play">${t.play}</p>`,
      small: m.tower.invented,
      lost: m.tower.lost(state.stage.at),
      more: demoButton(m.demo.watch),
    })}
    <section class="wrap floor">
      <div class="column">
        <h2 class="loud">${t.net}</h2>
        <p class="lead">${t.netText}</p>
        <div class="buttons">
          ${demoButton(m.demo.watch)}
          <a class="button" href="${hrefOf({ page: 'practice' })}">${t.ownPace}</a>
        </div>
      </div>
      <ul class="pile">
        ${t.netParts.map(([title = '', text = ''], index) =>
          block(
            'li',
            index,
            html`<h3>${title}</h3>
              <p>${text}</p>`,
          ),
        )}
      </ul>
    </section>
    <section class="wrap floor tall">
      <h2 class="loud">${t.steps}</h2>
      <ol class="stairs">
        ${(
          [
            [m.nav.lookUp, t.lookUp],
            [t.test, t.testText],
            [t.plan, t.planText],
          ] as const
        ).map(([title, text], index) =>
          block(
            'li',
            index,
            html`<h3>${title}</h3>
              <p>${text}</p>`,
          ),
        )}
      </ol>
    </section>
    <section class="wrap floor tall">
      <div class="column">
        <h2 class="loud">${t.contracts}</h2>
        <p class="lead">${t.contractsText}</p>
      </div>
      ${protocols(m)}
    </section>
    <section class="wrap floor">
      <div class="column">
        <h2 class="loud">${t.compared}</h2>
        <p class="lead">
          ${t.comparedText} <a href="${hrefOf({ page: 'method' })}">${t.seeMethod}</a>
        </p>
      </div>
      <div class="walls">
        ${wall(37, t.comparedMainnet, t.comparedMainnetOn)}
        ${wall(40, t.comparedTestnet, t.comparedOn)}
      </div>
    </section>
    ${WAVE}
    <div class="under">
      <section class="wrap floor tall">
        <h2 class="loud">${t.limits}</h2>
        <ul class="sunk">
          ${m.limits.map(([title = '', text = ''], index) =>
            block(
              'li',
              index,
              html`<h3>${title}</h3>
                <p>${text}</p>`,
            ),
          )}
        </ul>
      </section>
      <section class="wrap floor tall">
        <h2 class="loudest">${t.close}</h2>
        <div class="column">
          <p class="lead">${t.closeText}</p>
          <div class="buttons">
            <a class="button main" href="${hrefOf({ page: 'app' })}">${t.closeAsk}</a>
          </div>
        </div>
      </section>
    </div>`;
}

const WAVE = trusted(
  '<svg class="shore" viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22C90 4 190 4 300 20s210 18 320 2 200-18 300 0 190 16 280-2v21H0z"/></svg>',
);

/** A block like the ones of the tower, with words on its front. The first is the one on top. */
export const block = (tag: 'li' | 'div', index: number, content: Html): Html =>
  html`${trusted(`<${tag} class="block" style="--k:${index}">`)}${content}${trusted(`</${tag}>`)}`;

/** One brick for every loan that matched. */
const wall = (count: number, name: string, note: string): Html =>
  html`<div class="wall">
    <div class="bricks" aria-hidden="true">
      ${Array.from({ length: count }, () => html`<i></i>`)}
    </div>
    <p class="count">${count} / ${count}</p>
    <p><strong>${name}</strong></p>
    <p class="small soft">${note}</p>
  </div>`;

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

/** Each protocol as a tower, both on the same line. */
export function protocols({ protocols: t }: Messages): Html {
  const tower = (name: string, facts: readonly (readonly [string, string])[]) =>
    html`<section class="tower">
      <h3>${name}</h3>
      <dl class="pile">
        ${facts.map(([title, text], index) =>
          block(
            'div',
            index,
            html`<dt>${title}</dt>
              <dd>${text}</dd>`,
          ),
        )}
      </dl>
    </section>`;
  return html`<div class="towers">
    ${tower('XOXNO', [
      [t.health, t.xoxno.health],
      [t.prices, t.xoxno.prices],
      [t.lookUpBy, t.xoxno.lookUpBy],
    ])}
    ${tower('Blend v2.1', [
      [t.health, t.blend.health],
      [t.prices, t.blend.prices],
      [t.newLoans, t.blend.newLoans],
    ])}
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
