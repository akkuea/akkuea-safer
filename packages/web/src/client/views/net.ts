import { mulDiv, WAD } from '@akkuea/safer-core';
import type { NetLook } from '../../shared/testnet.ts';
import { amount, health, limitAt, toShown } from '../format.ts';
import { html, trusted, type Html } from '../html.ts';
import { hrefOf, onTestnet } from '../route.ts';
import { messagesOf, type State, type Watched } from '../state.ts';
import type { Messages } from '../messages.en.ts';
import { isOver, type Work } from '../testnet.ts';
import { reasons } from './home.ts';
import { figures, icon, outLink, panel } from './parts.ts';
import { guide, problemNotice, transaction, type Stop } from './practice.ts';

/** Two days, in seconds. Then it is time to sign another. */
const NEARLY_OVER = 2 * 86_400;

/** The page of one safety net. It watches while it is open. */
export function netPage(state: State): Html {
  const m = messagesOf(state);
  const t = m.net;
  const { watched, nets, now, wallet, work } = state;
  const cancelling = work?.what === 'cancel' ? work : null;
  const changing = (what: 'fall' | 'settle') => (work?.what === what ? work : null);
  const look = watched?.look ?? null;
  const problem = watched?.problem ?? null;
  if (!watched || !look) {
    return html`<div class="page-title">
      <h1 tabindex="-1">${problem ? t.cannot : t.looking}</h1>
      ${problem && problemNotice(m, problem)}
    </div>`;
  }

  const kept = nets.find(({ net }) => net === watched.net);
  const cancelled = look.state === 'used' ? kept?.cancelled : undefined;
  const hash = look.hash ?? cancelled ?? kept?.hash;
  const isOwner = wallet?.address === look.owner;
  const inAsset = (paying: bigint) => `${amount(paying, 2)} ${look.asset}`;
  const paid = inAsset(look.amount);
  // Somebody else's net, or one that ended in another way, is no practice.
  const stop: Stop | null =
    look.state === 'waiting' && look.canFall
      ? watched.misuse?.status === 'done'
        ? 'fall'
        : 'steal'
      : look.state === 'sent'
        ? kept?.settled === undefined
          ? 'return'
          : 'end'
        : null;
  const [less] = look.orElse;
  const place = look.protocol === 'xoxno' ? 'XOXNO' : 'Blend';
  const say = (factor: bigint | null) => (factor === null ? m.level.none : health(factor, 4));
  const then = watched.then?.look ?? null;
  // Once the first step has paid, the second look is the newest.
  const after = then && then.health !== null ? (then.after ?? then.health) : look.after;
  const waits = look.state === 'waiting' ? look : then?.state === 'waiting' ? then : null;
  const canFall = waits?.canFall === true;
  const isAllOver = isOver(look) && (watched.then === null || (then !== null && isOver(then)));
  const canRenew = isOwner && (isOver(look) || look.secondsLeft < NEARLY_OVER);
  const [title, text] = wordsFor(m, look, cancelled);

  return html`<div class="page-title">
    <div class="head">
      <p class="level ${look.state === 'sent' ? 'level-room' : 'level-none'}">${t.onTestnet}</p>
      <h1 tabindex="-1">${title}</h1>
      <p class="lead">${text}</p>
    </div>
    ${isOwner && stop && guide(m, stop)}
    ${scale({ ...look, ...(after !== undefined && { after }) }, t.liquidation, t.limit)}
    ${figures([
      look.state === 'sent'
        ? [t.healthNow, say(after ?? null), t.before(say(look.health))]
        : [t.healthNow, say(look.health), m.loan.healthNote],
      [t.limit, limitAt(look.limit), t.limitNote],
      [
        t.pays,
        paid,
        less === undefined
          ? t.paysNote
          : look.state !== 'sent'
            ? t.paysOr(inAsset(less))
            : look.holdsLess
              ? t.paidLess
              : t.paysNote,
      ],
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
      ${kept?.fell !== undefined && outLink(transaction(kept.fell), t.seeFall, 'button')}
      <a
        class="button"
        href="${hrefOf({ page: 'loan', of: onTestnet(look.owner), loan: look.loan })}"
        >${t.seeLoan}</a
      >
      ${canRenew && html`<button type="button" class="button" data-action="net-renew">${t.renew}</button>`}
      ${
        !isOver(look) &&
        html`<button type="button" class="button" data-action="look">
          ${icon('again')} ${t.lookNow}
        </button>`
      }
      ${
        !isOver(look) &&
        isOwner &&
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
    ${canRenew && !isOver(look) && html`<p class="small">${t.renewSoon}</p>`}
    <p class="small soft" role="status">
      ${
        isAllOver
          ? ''
          : watched.busy
            ? t.looking
            : t.watching(now - watched.lookedAt < 5 ? null : m.ago(now - watched.lookedAt))
      }
    </p>
    ${problem && problemNotice(m, problem)}
    ${cancelling?.problem && problemNotice(m, cancelling.problem)}
    ${
      look.state === 'waiting' &&
      html`<div class="protocols">
        ${misusePanel(m, watched.misuse)}
        ${isOwner && canFall && tryPanel(m, 'fall', changing('fall'))}
      </div>`
    }
    ${watched.then && secondStep(m, watched.then, isOwner && look.state !== 'waiting' && canFall ? tryPanel(m, 'fall', changing('fall')) : null)}
    ${look.state === 'sent' && isOwner && kept?.settled === undefined && tryPanel(m, 'settle', changing('settle'))}
    ${
      // Of one that was cancelled, or that expired, nobody can do anything.
      (look.state === 'sent' || !isOver(look)) &&
      html`<div class="protocols">
        ${look.state === 'sent' && panel(t.happened, null, reasons(t.story(say(look.health), limitAt(look.limit), place, kept?.fell !== undefined, look.from)))}
        ${panel(look.state === 'sent' ? t.allowed : t.can, null, reasons([...(look.from === 'loan' ? [t.offsetPromise] : t.promises.slice(0, 1)), ...(less === undefined ? [] : [t.lessToo]), ...(look.stopsAuction ? [t.bothTimes] : []), ...t.promises.slice(1)]))}
        ${
          !isOver(look) &&
          panel(
            t.share,
            t.shareText,
            html`<div class="buttons">
                ${copyButton(watched.copied === 'address' ? t.copied : t.copy, 'address')}
              </div>
              <p class="small soft">${t.command}</p>
              <pre><code>bun safer watch ${watched.net.slice(0, 24)}…${watched.then && ` ${watched.then.net.slice(0, 24)}…`}</code></pre>
              <div class="buttons">
                ${copyButton(watched.copied === 'command' ? t.copied : t.copyCommand, 'command')}
              </div>`,
          )
        }
      </div>`
    }
    ${kept?.settled !== undefined && html`<p class="small soft">${t.settled} ${outLink(transaction(kept.settled), t.seeTransaction, 'quiet')}</p>`}
  </div>`;
}

/** What a safety net is doing, in a title and a sentence. */
function wordsFor(
  { net: t }: Messages,
  look: NetLook,
  cancelled: string | undefined,
): [title: string, text: string] {
  const inAsset = (paying: bigint) => `${amount(paying, 2)} ${look.asset}`;
  const paid = inAsset(look.amount);
  const [less] = look.orElse;
  const place = look.protocol === 'xoxno' ? 'XOXNO' : 'Blend';
  const isOffset = look.from === 'loan';
  const shortInLoan: [string, string] = [t.shortInLoan, t.shortInLoanText(paid)];
  const words: Record<NetLook['state'], [string, string]> = {
    waiting: [
      t.waiting,
      `${t.waitingText(limitAt(look.limit), paid, place)}${look.holdsLess && less !== undefined ? ` ${t.holdsLess(inAsset(less))}` : ''}${look.lowest == null || look.lowest < WAD ? '' : ` ${t.lowest(health(toShown(look.lowest, 2, 'up')))}`}`,
    ],
    sent:
      look.calledOff === true
        ? [t.calledOff, t.calledOffText(paid, place)]
        : [t.sent, (isOffset ? t.sentOffset : t.sentText)(paid, place)],
    used: cancelled === undefined ? [t.used, t.usedText] : [t.cancelled, t.cancelledText],
    expired: [t.expired, t.expiredText],
    short: isOffset ? shortInLoan : [t.short, t.shortText(paid)],
    auction: [t.auction, t.auctionText],
    forged: [t.forged, t.forgedText],
    refused: isOffset ? shortInLoan : [t.refused, t.refusedText],
  };
  return words[look.state];
}

/** The second step of a safety net that pays in two, which has a page of its own too. */
function secondStep(
  m: Messages,
  { net, look }: NonNullable<Watched['then']>,
  fall: Html | null,
): Html {
  const t = m.net;
  const [title, text] = look ? wordsFor(m, look, undefined) : [t.looking, null];
  return html`<div class="protocols">
    ${panel(
      `${t.second}: ${title}`,
      text,
      html`${look?.state === 'sent' && html`<p>${t.healthNow} ${look.after == null ? m.level.none : health(look.after, 4)}</p>`}
        <div class="buttons">
          ${look?.hash !== undefined && outLink(transaction(look.hash), t.seeTransaction, 'button')}
          <a class="button" href="${hrefOf({ page: 'net', net })}">${t.openSecond}</a>
        </div>`,
    )}
    ${fall}
  </div>`;
}

/** Something that whoever owes can do to their own practice loan: bring it down, or repay it. */
function tryPanel(
  m: Messages,
  what: 'fall' | 'settle',
  work: Exclude<Work, { what: 'practice' }> | null,
): Html {
  const t = m.net.tries[what];
  const isBusy = work !== null && !work.problem && work.hash === undefined;
  return html`<section class="panel try" aria-live="polite">
    <h2>${t.title}</h2>
    <p class="soft">${t.text}</p>
    <div class="buttons">
      <button
        type="button"
        class="button ${what === 'fall' && 'main'}"
        data-action="${what}"
        ${isBusy && trusted('disabled')}
      >
        ${isBusy ? (work.signing ? m.practice.signing : t.busy) : t.button}
      </button>
    </div>
    ${work?.problem && problemNotice(m, work.problem)}
  </section>`;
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

/** A button that tries to steal with the signature, and what Stellar answers to each try. */
function misusePanel(m: Messages, misuse: Watched['misuse']): Html {
  const t = m.net.misuse;
  return html`<section class="panel" aria-live="polite">
    <header>
      <h2>${t.title}</h2>
      <p class="small soft">${t.text}</p>
    </header>
    <div class="buttons">
      <button
        type="button"
        class="button"
        data-action="misuse"
        ${misuse?.status === 'busy' && trusted('disabled')}
      >
        ${misuse?.status === 'busy' ? t.busy : misuse?.status === 'done' ? t.again : t.button}
      </button>
    </div>
    ${misuse?.status === 'failed' && problemNotice(m, misuse.problem)}
    ${
      misuse?.status === 'done' &&
      html`<ul class="reasons answers">
        ${misuse.answers.map(
          ({ what, said }) =>
            html`<li>
              <strong>${t.tries[what]}</strong>
              <span class="soft"
                >${said === null ? t.taken : said.includes('Error(Auth, InvalidAction)') ? t.refused : t.otherwise}</span
              >
              ${said !== null && html`<code>${said}</code>`}
            </li>`,
        )}
      </ul>`
    }
  </section>`;
}
