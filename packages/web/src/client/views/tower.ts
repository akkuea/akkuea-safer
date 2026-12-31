import { stringify } from '../../shared/json.ts';
import type { ValuedLoan } from '../../shared/loans.ts';
import { fallOf, type Fall } from '../fall.ts';
import { percent } from '../format.ts';
import { html, trusted, type Html } from '../html.ts';
import { ageAtRead, byUrgency, levelOf, triggers } from '../risk.ts';
import { hrefOf } from '../route.ts';
import { messagesOf, protocolOf, titleOf, type Shown, type State } from '../state.ts';
import { moveText } from './overview.ts';
import { icon, levelMark, levelTag } from './parts.ts';

interface Scene {
  /** What to build, or `null` while there is nothing yet. */
  readonly fall: Fall | null;
  readonly words: Html;
  /** What has to be said next to the buttons. */
  readonly small: string | null;
  /** What to say once nothing is left. */
  readonly lost: string;
  readonly lostText?: string;
  /** More to press then. */
  readonly more?: Html;
}

/** The tower and the words next to it. The same elements for every loan, so that one becomes the next. */
export function stage(state: State, { fall, words, small, lost, lostText, more }: Scene): Html {
  const { tower: t } = messagesOf(state);
  const { net, sound, sea } = state.stage;
  const falls = fall?.way.direction !== 'rises';
  const press = (value: string, look: string, text: string) =>
    html`<button type="button" class="${look}" data-action="tower" data-value="${value}">
      ${text}
    </button>`;
  const wasOpen = fall?.room === 0n;
  return html`<div class="stage ${sea}">
    <div class="scene">
      <safer-tower
        fall="${fall ? stringify(fall) : ''}"
        language="${state.language}"
        theme="${state.dark ? 'dark' : 'light'}"
      ></safer-tower>
      <h1 tabindex="-1">${t.ask}<span class="hidden"> ${t.word(falls)}</span></h1>
      <div class="lost" role="status">
        ${
          sea === 'high' &&
          html`<h2 class="loud">${lost}</h2>
            <p>${lostText ?? t.lostText}</p>
            <div class="buttons">
              ${more}
              ${
                !wasOpen &&
                html`${press('again-net', more ? 'button' : 'button main', t.againNet)}
                ${press('again', 'button', t.again)}`
              }
            </div>`
        }
      </div>
    </div>
    <div class="below">
      <div class="words">
        ${words}
        <div class="buttons acts" ${(!fall || wasOpen) && trusted('hidden')}>
          ${press('crash', 'button alarm', t.crash(falls))}
          <button
            type="button"
            class="button switch"
            data-action="tower"
            data-value="net"
            role="switch"
            aria-checked="${net === 'on' ? 'true' : 'false'}"
          >
            <i></i>${t.net[net]}
          </button>
          <button
            type="button"
            class="button square toggle"
            data-action="tower"
            data-value="sound"
            aria-label="${t.sound}"
            aria-pressed="${sound ? 'true' : 'false'}"
          >
            ${icon('sound')}
          </button>
        </div>
        <p class="tiny soft">${small}</p>
      </div>
    </div>
  </div>`;
}

/** The loans of an address that a tower can show, the most urgent first. */
export const towersOf = ({ lookup }: Shown): ValuedLoan[] =>
  lookup.loans
    .filter((loan) => loan.status === 'valued')
    .filter((loan) => fallOf(loan) !== null)
    .sort(byUrgency);

/** Somebody's own loan as a tower. */
export function towerPage(state: State, shown: Shown, loan: ValuedLoan): Html {
  const { m, of } = shown;
  const t = m.tower;
  const level = levelOf(loan);
  const [nearest] = triggers(loan);
  const age = nearest ? m.ago(ageAtRead(loan, nearest.asset) + shown.elapsed) : '';
  const move = nearest ? moveText(shown, loan, nearest) : '';
  const isOpen = level === 'open';
  const [title, text] = isOpen
    ? [m.loan.open, m.loan.openText(protocolOf(loan))]
    : level === 'unsure'
      ? [m.loan.unsure, m.loan.unsureText(age, move)]
      : [m.loan.before(move), m.loan.usesPrice(age)];
  const all = towersOf(shown);
  const link = html`<a class="button main" href="${hrefOf({ page: 'loan', of, loan: loan.id })}"
    >${t.open}</a
  >`;
  return stage(state, {
    fall: fallOf(loan),
    words: html`<div class="own">
        ${levelTag(level, m.level[level])}
        ${
          // The sea says it already.
          !isOpen &&
          html`<p class="lead strong">${title}</p>
            <p class="small soft">${text}</p>`
        }
      </div>
      ${
        all.length > 1 &&
        html`<nav class="picks" aria-label="${m.nav.loans}">
          ${all.map((other) => {
            const [first] = triggers(other);
            return html`<a
              class="button"
              href="${hrefOf({ page: 'tower', of, loan: other.id })}"
              ${other === loan && trusted('aria-current="page"')}
              >${levelMark(levelOf(other))}<span>${titleOf(shown, other)}</span
              ><span class="number">${first && percent(first.distance)}</span></a
            >`;
          })}
        </nav>`
      }
      <div class="buttons">
        ${!isOpen && link}<a class="quiet" href="${hrefOf({ page: 'app' })}">${t.another}</a>
      </div>`,
    small: isOpen ? null : `${t.layers} ${t.pretend}`,
    lost: isOpen ? title : t.couldLose(state.stage.at),
    ...(isOpen && { lostText: text }),
    more: link,
  });
}

/** While the network answers, the word floats and waits for its tower. */
export function towerLoading(state: State): Html {
  const { loading: t } = messagesOf(state);
  const isSlow = state.reading?.status === 'reading' && state.reading.slow;
  return stage(state, {
    fall: null,
    words: html`<div class="own" role="status">
      <p class="lead strong">${t.title}</p>
      <p class="small soft">${t.lead}</p>
      ${isSlow && html`<p class="small">${t.slow}</p>`}
    </div>`,
    small: null,
    lost: '',
  });
}
