import { html, trusted, type Html } from '../html.ts';
import { EXAMPLE, hrefOf } from '../route.ts';
import { messagesOf, type State } from '../state.ts';
import { block, lookUpForm } from './home.ts';
import { keptNets } from './kept.ts';
import { demoButton } from './practice.ts';

/** Where the app starts: an address to look up, or something to try without one. */
export function start(state: State): Html {
  const m = messagesOf(state);
  const t = m.start;
  const door = (index: number, [title = '', text = '']: readonly string[], way: Html) =>
    block(
      'li',
      index,
      html`<h3>${title}</h3>
        <p>${text}</p>
        ${way}`,
    );
  const link = (href: string, text: string) => html`<a class="button" href="${href}">${text}</a>`;
  return html`<div class="head">
      <h1 tabindex="-1">${t.title}</h1>
      <p class="lead">${t.lead}</p>
    </div>
    ${lookUpForm(m, state.search)}
    <section class="column">
      <h2>${t.without}</h2>
      <ul class="doors">
        ${door(0, t.demo, demoButton(m.demo.watch))}
        ${door(1, t.practice, link(hrefOf({ page: 'practice' }), m.practice.open))}
        ${door(2, t.example, link(hrefOf({ page: 'overview', of: EXAMPLE }), t.openExample))}
      </ul>
    </section>
    ${
      state.nets.length > 0 &&
      html`<section class="column" ${trusted('id="nets"')}>
        <div>
          <h2>${t.nets}</h2>
          <p class="small soft">${t.netsText}</p>
        </div>
        ${keptNets(m, state.nets)}
      </section>`
    }`;
}
