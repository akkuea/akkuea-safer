import { mulDiv, WAD } from '@akkuea/safer-core';
import type { NetLook } from '../../shared/testnet.ts';
import { amount, health } from '../format.ts';
import { html, trusted, type Html } from '../html.ts';
import { hrefOf, onTestnet } from '../route.ts';
import { messagesOf, type State } from '../state.ts';
import { isOver } from '../testnet.ts';
import { reasons } from './home.ts';
import { figures, icon, outLink, panel } from './parts.ts';
import { problemNotice, transaction } from './practice.ts';

/** The page of one safety net. It watches while it is open. */
export function netPage(state: State): Html {
  const m = messagesOf(state);
  const t = m.net;
  const { watched, nets, now, wallet, work } = state;
  const cancelling = work?.what === 'cancel' ? work : null;
  const look = watched?.look ?? null;
  const problem = watched?.problem ?? null;
  if (!watched || !look) {
    return html`<div class="wrap page-title">
      <h1 tabindex="-1">${problem ? t.cannot : t.looking}</h1>
      ${problem && problemNotice(m, problem)}
    </div>`;
  }

  const kept = nets.find(({ net }) => net === watched.net);
  const cancelled = look.state === 'used' ? kept?.cancelled : undefined;
  const hash = look.hash ?? cancelled ?? kept?.hash;
  const paid = `${amount(look.amount, 2)} ${look.asset}`;
  const place = look.protocol === 'xoxno' ? 'XOXNO' : 'Blend';
  const say = (factor: bigint | null) => (factor === null ? m.level.none : health(factor, 4));
  const [title, text] = {
    waiting: [t.waiting, t.waitingText(health(look.limit), paid, place)],
    sent: [t.sent, t.sentText(paid, place)],
    used: cancelled === undefined ? [t.used, t.usedText] : [t.cancelled, t.cancelledText],
    expired: [t.expired, t.expiredText],
    short: [t.short, t.shortText(paid)],
    refused: [t.refused, t.refusedText],
  }[look.state];

  return html`<div class="wrap page-title">
    <div class="head">
      <p class="level ${look.state === 'sent' ? 'level-room' : 'level-none'}">${t.onTestnet}</p>
      <h1 tabindex="-1">${title}</h1>
      <p class="lead">${text}</p>
    </div>
    ${scale(look, t.liquidation, t.limit)}
    ${figures([
      look.state === 'sent'
        ? [t.healthNow, say(look.after ?? null), t.before(say(look.health))]
        : [t.healthNow, say(look.health), m.loan.healthNote],
      [t.limit, health(look.limit), t.limitNote],
      [t.pays, paid, t.paysNote],
      [
        t.lasts,
        isOver(look)
          ? look.state === 'expired'
            ? t.expired
            : cancelled === undefined
              ? t.keptUsed
              : t.cancelled
          : t.days(Math.floor(look.secondsLeft / 86_400)),
        isOver(look) ? '' : t.lastsNote,
      ],
    ])}
    <div class="buttons">
      ${hash !== undefined && outLink(transaction(hash), t.seeTransaction, 'button main')}
      <a
        class="button"
        href="${hrefOf({ page: 'loan', of: onTestnet(look.owner), loan: look.loan })}"
        >${t.seeLoan}</a
      >
      ${
        !isOver(look) &&
        html`<button type="button" class="button" data-action="look">
          ${icon('again')} ${t.lookNow}
        </button>`
      }
      ${
        !isOver(look) &&
        wallet?.address === look.owner &&
        html`<button
          type="button"
          class="button"
          data-action="cancel"
          ${cancelling && !cancelling.problem && trusted('disabled')}
        >
          ${cancelling && !cancelling.problem ? m.practice.working : t.cancel}
        </button>`
      }
    </div>
    <p class="small soft" role="status">
      ${
        isOver(look)
          ? ''
          : watched.busy
            ? t.looking
            : t.watching(now - watched.lookedAt < 5 ? null : m.ago(now - watched.lookedAt))
      }
    </p>
    ${problem && problemNotice(m, problem)}
    ${cancelling?.problem && problemNotice(m, cancelling.problem)}
    <div class="protocols">
      ${panel(t.can, null, reasons(t.promises))}
      ${look.state === 'sent' && panel(t.happened, null, reasons(t.story(say(look.health), health(look.limit), place)))}
      ${
        !isOver(look) &&
        panel(
          t.share,
          t.shareText,
          html`<div class="buttons">
              ${copyButton(watched.copied === 'address' ? t.copied : t.copy, 'address')}
            </div>
            <p class="small soft">${t.command}</p>
            <pre><code>bun safer watch ${watched.net.slice(0, 24)}…</code></pre>
            <div class="buttons">
              ${copyButton(watched.copied === 'command' ? t.copied : t.copyCommand, 'command')}
            </div>`,
        )
      }
    </div>
  </div>`;
}

/** Health on a line that starts where liquidation does and ends at 2. */
function scale(
  { health: before, after, limit, state }: NetLook,
  floor: string,
  line: string,
): Html {
  const at = (factor: bigint | null | undefined): number => {
    if (factor === null || factor === undefined) return 100;
    const above = factor > WAD ? factor - WAD : 0n;
    return Math.min(100, Number(mulDiv(above, 1000n, WAD, 'down')) / 10);
  };
  const now = state === 'sent' ? after : before;
  return html`<div class="scale" aria-hidden="true">
    <p class="scale-word small" style="--at:${at(limit).toFixed(1)}%">${line}</p>
    <div class="scale-line">
      <span class="scale-now" style="width:${at(now).toFixed(1)}%"></span>
      ${
        state === 'sent' &&
        html`<span class="scale-before" style="left:${at(before).toFixed(1)}%"></span>`
      }
      <span class="scale-limit" style="left:${at(limit).toFixed(1)}%"></span>
    </div>
    <p class="small soft">${floor}</p>
  </div>`;
}

const copyButton = (text: string, what: 'address' | 'command'): Html =>
  html`<button type="button" class="button" data-action="copy-net" data-value="${what}">
    ${text}
  </button>`;
