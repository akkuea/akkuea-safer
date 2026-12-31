import { healthFactor } from '@akkuea/safer-core';
import { stringify } from '../../shared/json.ts';
import { DEMO_STEPS, isGoing, type Demo, type DemoStep } from '../demo.ts';
import { fallOf } from '../fall.ts';
import { amount, health } from '../format.ts';
import { html, type Child, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import { decimalsOf } from '../risk.ts';
import { hrefOf } from '../route.ts';
import { messagesOf, type State } from '../state.ts';
import { icon, outLink } from './parts.ts';
import { demoButton, nextStep, problemNotice, transaction } from './practice.ts';

const NAMES = { xoxno: 'XOXNO', blend: 'Blend' } as const;

/** A whole rescue with one press. The tower is the loan on testnet, and moves when the loan does. */
export function demoPage(state: State): Html {
  const m = messagesOf(state);
  const { demo, stage } = state;
  const loan = demo?.after ?? demo?.before;
  const fall = loan ? fallOf(loan) : null;
  return html`<div class="stage of-demo">
    <div class="scene">
      <safer-tower
        fall="${fall ? stringify(fall) : ''}"
        live="${liveOf(demo)}"
        language="${state.language}"
        theme="${state.dark ? 'dark' : 'light'}"
      ></safer-tower>
      <h1 tabindex="-1">${m.tower.ask}<span class="hidden"> ${m.tower.word(true)}</span></h1>
      <button
        type="button"
        class="button square toggle"
        data-action="tower"
        data-value="sound"
        aria-label="${m.tower.sound}"
        aria-pressed="${stage.sound ? 'true' : 'false'}"
      >
        ${icon('sound')}
      </button>
    </div>
    <div class="below">
      <div class="words">${demo ? story(m, demo) : before(m)}</div>
    </div>
  </div>`;
}

/** What the tower has to show: a net that waits, one that holds the loan, or one that paid. */
const liveOf = (demo: Demo | null): string =>
  !demo?.net ? 'none' : demo.after ? 'paid' : demo.fell === undefined ? 'net' : 'caught';

function before(m: Messages): Html {
  const t = m.demo;
  return html`<div class="column intro">
    <h2 class="loud">${t.title}</h2>
    <p class="lead">${t.lead}</p>
    <div class="buttons">
      ${demoButton(t.on(NAMES.xoxno))}
      ${demoButton(t.on(NAMES.blend), { protocol: 'blend', look: 'button' })}
    </div>
    <p class="small soft">${t.key} <a href="${hrefOf({ page: 'practice' })}">${t.slowly}</a></p>
  </div>`;
}

function story(m: Messages, demo: Demo): Html {
  const t = m.demo;
  const { at, problem, seconds, net, protocol } = demo;
  const here = at === null ? DEMO_STEPS.length : DEMO_STEPS.indexOf(at);
  const [title, text] =
    seconds !== undefined
      ? [t.saved, t.savedText(seconds)]
      : problem
        ? [t.stopped, null]
        : [t.steps[at ?? 'return'].now, null];
  return html`<div class="column">
    <div role="status">
      <h2 class="loud">${title}</h2>
      ${text !== null && html`<p class="lead">${text}</p>`}
      ${demo.moved && !problem && html`<p class="small soft">${t.moved(NAMES[protocol])}</p>`}
    </div>
    <ol class="story">
      ${DEMO_STEPS.map((step, index) => {
        const isDone = index < here;
        const isNow = index === here;
        const [said, link] = isDone || isNow ? tell(m, demo, step) : [null, null];
        return html`<li class="${isDone ? 'done' : isNow ? (problem ? 'stuck' : 'now') : ''}">
          <strong>${t.steps[step].name}</strong> ${link}
          ${said !== null && html`<span class="small soft">${said}</span>`}
        </li>`;
      })}
    </ol>
    ${problem && problemNotice(m, problem)}
    ${
      !isGoing(demo) &&
      html`<div class="buttons">
        ${
          problem && seconds === undefined
            ? demoButton(t.again, { protocol })
            : html`<a class="button main" href="${hrefOf({ page: 'app' })}">${t.mine}</a>
                ${net && html`<a class="button" href="${hrefOf({ page: 'net', net: net.net })}">${t.seeNet}</a>`}
                ${demoButton(t.on(NAMES[other(protocol)]), { protocol: other(protocol), look: 'button' })}`
        }
      </div>`
    }
  </div>`;
}

const other = (protocol: Demo['protocol']) => (protocol === 'xoxno' ? 'blend' : 'xoxno');

/** What happened in a step, with real numbers, and where to check it. */
function tell(m: Messages, demo: Demo, step: DemoStep): readonly [Child, Html | null] {
  const t = m.demo;
  const see = (hash: string | undefined) =>
    hash === undefined ? null : outLink(transaction(hash), t.see, 'quiet');
  const { opened, before: loan, net, answers, fell, look, settled } = demo;
  switch (step) {
    case 'open': {
      if (!loan) return [m.practice.steps[nextStep(opened)], null];
      const [has] = loan.position.collateral;
      const [owes] = loan.position.debt;
      if (!has || !owes) return [null, null];
      const say = (leg: typeof has) =>
        `${amount(leg.amount, Math.min(2, decimalsOf(leg)))} ${loan.names[leg.asset] ?? leg.asset}`;
      const factor = health(healthFactor(loan.position) ?? 0n);
      return [t.opened(say(has), say(owes), factor), see(opened.at(-1)?.hash)];
    }
    case 'sign':
      return [
        net ? t.signed(`${amount(net.amount, 2)} ${net.asset}`, health(net.limit)) : null,
        null,
      ];
    case 'steal':
      return [answers ? t.refused(answers.filter(({ said }) => said !== null).length) : null, null];
    case 'fall':
      return [
        look?.health ? t.fell(health(look.health)) : fell === undefined ? null : t.falling,
        see(fell),
      ];
    case 'rescue':
      return look?.after
        ? [t.paid(`${amount(look.amount, 2)} ${look.asset}`, health(look.after)), see(look.hash)]
        : [null, null];
    case 'return':
      return [settled === undefined ? null : t.returned, see(settled)];
  }
}
