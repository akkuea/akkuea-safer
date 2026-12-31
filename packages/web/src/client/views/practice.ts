import type { Protocol } from '../../shared/testnet.ts';
import { html, trusted, type Html } from '../html.ts';
import { health } from '../format.ts';
import type { Messages } from '../messages.en.ts';
import { hrefOf, type Copied } from '../route.ts';
import { messagesOf, type State } from '../state.ts';
import { copyOf, type Problem, type StepDone, type Work } from '../testnet.ts';
import { icon, notice, outLink, panel } from './parts.ts';

const STEPS = ['fund', 'trust', 'supply', 'borrow'] as const;

export const transaction = (hash: string): string =>
  `https://stellar.expert/explorer/testnet/tx/${hash}`;

/** Opens a loan with test money, one signature at a time. */
export function practice(state: State): Html {
  const m = messagesOf(state);
  const t = m.practice;
  const { work } = state;
  const going = work?.what === 'practice' ? work : null;
  const isBusy = going !== null && !going.problem;
  const choice = (protocol: Protocol, name: string, text: string) =>
    html`<section class="panel">
      <h2>${name}</h2>
      <p class="soft">${text}</p>
      <div class="buttons">
        <button
          type="button"
          class="button main"
          data-action="practice"
          data-value="practice ${protocol}"
          ${isBusy && trusted('disabled')}
        >
          ${t.open}
        </button>
        <button
          type="button"
          class="button"
          data-action="practice"
          data-value="varial ${protocol}"
          ${isBusy && trusted('disabled')}
        >
          ${t.varial}
        </button>
      </div>
    </section>`;

  const like = state.route.page === 'practice' ? state.route.like : undefined;
  const copied = like && health(copyOf(like));
  const places = {
    xoxno: choice('xoxno', 'XOXNO', t.xoxno),
    blend: choice('blend', 'Blend v2.1', t.blend),
  };
  return html`<div class="page-title">
    <h1 tabindex="-1">${copied === undefined ? t.title : t.copyTitle(copied)}</h1>
    <p class="lead">
      ${
        like && copied !== undefined
          ? html`${t.copyLead} ${copied !== like.health && t.copyNear(like.health, copied)}`
          : html`${t.lead} <a href="${hrefOf({ page: 'demo' })}">${t.inOne}</a>`
      }
    </p>
    ${guide(m, 'open')}
    <div class="protocols">
      ${like ? places[like.protocol] : html`${places.xoxno} ${places.blend}`}
    </div>
    ${going && progress(m, going, copied)}
    <p class="small soft narrow">${t.key}</p>
  </div>`;
}

/** Where somebody is on the way from a loan to a rescue. */
export type Stop = 'open' | 'sign' | 'steal' | 'fall' | 'return' | 'end';
const STOPS = ['open', 'sign', 'steal', 'fall', 'return'] as const;

export function guide({ practice: t }: Messages, at: Stop): Html {
  const here = at === 'end' ? STOPS.length : STOPS.indexOf(at);
  return html`<ol class="guide" aria-label="${t.guide}">
    ${STOPS.map(
      (stop, index) =>
        html`<li
          class="${index < here ? 'done' : ''}"
          ${index === here && trusted('aria-current="step"')}
        >
          ${t.stops[stop]}
        </li>`,
    )}
  </ol>`;
}

/** A button that does a whole rescue. */
export const demoButton = (
  text: string,
  { protocol = 'xoxno', look = 'button main' }: { protocol?: Protocol; look?: string } = {},
): Html =>
  html`<button type="button" class="${look}" data-action="demo" data-value="${protocol}">
    ${icon('play')} ${text}
  </button>`;

/** What comes next. Whoever comes back halfway goes on from there, so the first steps can be missing. */
export function nextStep(done: readonly StepDone[]): (typeof STEPS)[number] {
  const last = done.at(-1);
  return (last && STEPS[STEPS.indexOf(last.step) + 1]) ?? (last ? 'borrow' : 'fund');
}

function progress(
  m: Messages,
  { done, signing, problem }: Extract<Work, { what: 'practice' }>,
  copied?: string,
) {
  const t = m.practice;
  const next = STEPS.indexOf(nextStep(done));
  return html`<section class="panel" aria-live="polite">
    <h2>${problem ? t.stopped : signing ? t.signing : t.working}</h2>
    <ol class="steps">
      ${STEPS.map((step, index) => {
        const found = done.find((one) => one.step === step);
        const now = !found && index === next && !problem;
        return html`<li class="${found ? 'done' : now ? 'now' : ''}">
          <span>${step === 'borrow' && copied !== undefined ? t.owe(copied) : t.steps[step]}</span
          >${found?.hash !== undefined && outLink(transaction(found.hash), t.see, 'quiet')}
        </li>`;
      })}
    </ol>
    ${problem && problemNotice(m, problem)}
  </section>`;
}

/** What went wrong with a signature or a payment. The words of the network come last, as they are. */
export function problemNotice(m: Messages, { why, said }: Problem): Html {
  const [title, text] = m.problems[why];
  return notice(
    title,
    html`${text} ${said !== undefined && html`<code>${said}</code>`}`,
    'warning',
  );
}

/** Invites whoever cannot sign for a loan of testnet. */
export const wayIn = (m: Messages): Html =>
  html`<div class="buttons">
    <button type="button" class="button" data-action="connect" data-value="varial">
      ${m.practice.connect}
    </button>
    <a class="button" href="#/practice">${icon('layers')} ${m.practice.open}</a>
  </div>`;

/** Points at the practice page from a loan with real money, to try a copy of it. */
export const invitation = (m: Messages, like?: Copied): Html =>
  panel(
    m.net.teaser,
    m.net.teaserText,
    html`<div class="buttons">
      ${demoButton(m.demo.watch)}
      <a class="button" href="${hrefOf({ page: 'practice', ...(like && { like }) })}"
        >${like ? m.practice.copy : m.practice.open}</a
      >
    </div>`,
  );
