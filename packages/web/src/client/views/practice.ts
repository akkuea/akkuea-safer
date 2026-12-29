import type { Protocol } from '../../shared/testnet.ts';
import { html, trusted, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import { messagesOf, type State } from '../state.ts';
import type { Problem, Work } from '../testnet.ts';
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

  return html`<div class="wrap page-title">
    <h1 tabindex="-1">${t.title}</h1>
    <p class="lead">${t.lead}</p>
    <div class="protocols">
      ${choice('xoxno', 'XOXNO', t.xoxno)} ${choice('blend', 'Blend v2.1', t.blend)}
    </div>
    ${going && progress(m, going)}
    <p class="small soft narrow">${t.key}</p>
  </div>`;
}

function progress(m: Messages, { done, signing, problem }: Extract<Work, { what: 'practice' }>) {
  const t = m.practice;
  // Whoever comes back halfway goes on from there, so the first steps can be missing.
  const next = STEPS.indexOf(done.at(-1)?.step ?? 'fund') + (done.length > 0 ? 1 : 0);
  return html`<section class="panel" aria-live="polite">
    <h2>${problem ? t.stopped : signing ? t.signing : t.working}</h2>
    <ol class="steps">
      ${STEPS.map((step, index) => {
        const found = done.find((one) => one.step === step);
        const now = !found && index === next && !problem;
        return html`<li class="${found ? 'done' : now ? 'now' : ''}">
          <span>${t.steps[step]}</span>${
            found?.hash !== undefined && outLink(transaction(found.hash), t.see, 'quiet')
          }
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

/** Points at the practice page from a loan with real money. */
export const invitation = (m: Messages): Html =>
  panel(
    m.net.teaser,
    m.net.teaserText,
    html`<div class="buttons">
      <a class="button" href="#/practice">${m.practice.open}</a>
    </div>`,
  );
