import {
  healthAfterOffset,
  healthFactor,
  interestOf,
  mulDiv,
  parseWad,
  WAD,
  withPrices,
  type Position,
} from '@akkuea/safer-core';
import type { UnpricedLoan, ValuedLoan } from '../../shared/loans.ts';
import { amount, health, limitAt, percent, plain, price } from '../format.ts';
import { html, trusted, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import {
  ageAtRead,
  applyPlan,
  decimalsOf,
  disagrees,
  GOALS,
  isOld,
  levelOf,
  mostFor,
  moved,
  planFor,
  planIn,
  roomFor,
  sideOf,
  triggers,
  wayBack,
  type Plan,
  type Trigger,
} from '../risk.ts';
import {
  canSign,
  nameOf,
  protocolOf,
  siteOf,
  type Rehearsal,
  type Shown,
  type State,
} from '../state.ts';
import { lacksFor, paidBy, stepsOf, type Wish, type Work } from '../testnet.ts';
import { checkPanel } from './check.ts';
import { costPanel } from './cost.ts';
import { bareHoldings, valuedHoldings } from './holdings.ts';
import { howOften } from '../history.ts';
import { height, moveText, triggerPanel } from './overview.ts';
import {
  beforeAfter,
  drawing,
  figures,
  legend,
  levelTag,
  notice,
  options,
  outLink,
  panel,
  slider,
} from './parts.ts';
import { keptNets } from './kept.ts';
import { guide, invitation, problemNotice, transaction, wayIn } from './practice.ts';

/** The furthest that the price slider goes, in thousandths. */
export const FURTHEST = 500;

export function loanPage(shown: Shown, loan: ValuedLoan, state: State): Html {
  const { trial } = state;
  const { m } = shown;
  const { position } = loan;
  const list = triggers(loan);
  const level = levelOf(loan);
  if (level === 'none') return withoutDebt(shown, loan);

  const chosen = list.find(({ asset }) => asset === trial.asset) ?? list[0];
  const plan = planIn(position, trial.plan);
  // Whoever practises came here to sign, so that comes first.
  const isMine = canSign(shown, state.wallet);
  const net = plan && netPanel(shown, loan, plan, state);
  return html`${head(shown, loan, list[0])} ${isMine && guide(m, 'sign')}
    ${facts(shown, loan, list[0])} ${warnings(shown, loan)} ${isMine && net}
    <div class="two">
      ${roomPanel(shown, loan, list, chosen, trial.move, plan)}
      ${plan && planPanel(shown, loan, chosen, plan, state)}
    </div>
    ${!isMine && net}
    ${costPanel(shown, loan, chosen, {
      share: (WAD * BigInt(trial.move)) / 1000n,
      price: chosen ? priceAfter(loan, chosen, trial.move) : 0n,
    })}
    ${triggerPanel(shown, [loan])} ${valuedHoldings(m, loan, shown.elapsed)}
    ${!shown.isExample && checkPanel(m, loan, state.check)}`;
}

const ageNow = ({ elapsed }: Shown, loan: ValuedLoan, asset: string) =>
  ageAtRead(loan, asset) + elapsed;

function head(shown: Shown, loan: ValuedLoan, nearest: Trigger | undefined): Html {
  const { m } = shown;
  const t = m.loan;
  const level = levelOf(loan);
  const [title, text] = ((): [string, string] => {
    if (level === 'open') return [t.open, t.openText(protocolOf(loan))];
    if (!nearest) return [t.noTrigger, t.noTriggerText];
    const ago = m.ago(ageNow(shown, loan, nearest.asset));
    const move = moveText(shown, loan, nearest);
    return level === 'unsure'
      ? [t.unsure, t.unsureText(ago, move)]
      : [t.before(move), t.usesPrice(ago)];
  })();
  return html`<div class="head ${level === 'open' && 'alarm'}">
    ${levelTag(level, m.level[level])}
    <h1 tabindex="-1">${title}</h1>
    <p class="lead">${text}</p>
  </div>`;
}

function facts(shown: Shown, loan: ValuedLoan, nearest: Trigger | undefined): Html {
  const { m } = shown;
  const t = m.loan;
  const factor = healthFactor(loan.position) ?? 0n;
  const first = [t.health, health(factor, 4), t.healthNote] as const;
  if (!nearest) {
    const passed = factor < WAD ? t.passed : t.none;
    return figures([first, [t.price, passed]]);
  }
  const { asset, direction, distance } = nearest;
  const name = nameOf(loan, asset);
  const quote = loan.prices.find((candidate) => candidate.asset === asset);
  return figures([
    first,
    [
      m.moves.room(name, direction === 'falls'),
      percent(distance),
      isOld(loan, asset) ? t.withOldPrice : t.withPrice,
    ],
    [t.price, price(nearest.price, direction === 'falls' ? 'up' : 'down'), name],
    [t.inUse, quote ? price(quote.usd) : t.none, m.ago(ageNow(shown, loan, asset))],
  ]);
}

function warnings({ m }: Shown, loan: ValuedLoan): Html[] {
  const t = m.loan;
  const { source, reportedHealth } = loan;
  const list: Html[] = [];
  if (disagrees(loan)) {
    const theirs = reportedHealth === null ? m.level.none : health(reportedHealth ?? 0n, 4);
    list.push(notice(t.disagreeTitle, t.disagreeText(theirs), 'warning'));
  }
  if (source.protocol === 'blend' && !source.supplying) {
    list.push(notice(t.frozenTitle, t.frozenText));
  } else if (source.protocol === 'blend' && !source.borrowing) {
    list.push(notice(t.noBorrowTitle, t.noBorrowText));
  }
  return list;
}

function roomPanel(
  shown: Shown,
  loan: ValuedLoan,
  list: readonly Trigger[],
  chosen: Trigger | undefined,
  move: number,
  plan: Plan | null,
): Html {
  const { m } = shown;
  const t = m.loan;
  const d = m.drawing;
  const { position } = loan;
  const isOpen = levelOf(loan) === 'open';
  const old = levelOf(loan) === 'unsure';
  // An open loan has no trigger left.
  const way = chosen ?? wayBack(loan);
  const falls = way.direction === 'falls';
  const today = isOpen ? 0n : (chosen?.distance ?? null);
  const change = (WAD * BigInt(move)) / 1000n;
  const left = today === null ? null : today > change ? today - change : 0n;
  const goal = plan && plan.amount > 0n ? roomFor(applyPlan(position, plan), way) : null;
  const gains = plan !== null && plan.amount > 0n && (goal === null || goal > (today ?? 0n));
  const say = (share: bigint | null) => (share === null ? d.noPrice : percent(share));

  return panel(
    t.drawing,
    t.drawingText,
    html`${
      list.length > 1 &&
      options(
        t.asset,
        list.map(({ asset, direction }) => ({
          text: m.moves.happens(nameOf(loan, asset), direction === 'falls'),
          action: 'asset',
          value: asset,
          on: asset === way.asset,
        })),
        'loose',
      )
    }
    ${drawing(
      {
        kind: 'loan',
        stack: {
          now: height(left),
          was: height(today),
          ...(gains && { plan: height(goal) }),
          dim: old,
        },
        ...(!isOpen && {
          now: {
            value: say(left),
            note: left === null ? d.noneClose : move > 0 ? d.after : old ? d.lastKnown : d.ofRoom,
          },
        }),
        ...(move > 0 && { was: { value: say(today), note: d.today } }),
        ...(gains && { plan: { value: say(goal), note: d.withPlan } }),
        line:
          isOpen || !chosen
            ? isOpen
              ? d.isOpen
              : d.startsHere
            : d.starts(price(chosen.price, falls ? 'up' : 'down')),
      },
      `room-${loan.id}-${way.asset}`,
    )}
    ${legend([
      ...(isOpen
        ? []
        : ([
            [old ? 'old' : 'left', old ? d.lastKnown : d.left],
            ['lost', d.lost],
          ] as const)),
      ['gained', d.gained],
    ])}
    ${
      chosen &&
      html`${slider({
          id: 'move',
          label: m.moves.if(nameOf(loan, chosen.asset), falls),
          value: `${percent(change)} · ${price(priceAfter(loan, chosen, move))}`,
          min: 0,
          max: FURTHEST,
          step: 5,
          at: move,
        })}
        <p class="small outcome" aria-live="polite">${outcome(m, position, chosen, move, plan)}</p>
        ${falls && nameOf(loan, chosen.asset) === 'XLM' && lastYear(m, chosen.distance)}`
    }
    ${!isOpen && interestAlone(m, loan)}`,
  );
}

/** What XLM did last year, for whoever wonders whether that much room is a lot. */
const lastYear = ({ history: t }: Messages, distance: bigint): Html => {
  const { week, month } = howOften(distance);
  return html`<p class="small soft">
    ${month[0] === 0 ? t.never(percent(distance)) : t.often(percent(distance), week, month)}
    ${t.next} ${outLink(HOW_WE_COUNTED, t.how, 'quiet')}
  </p>`;
};
/** What waiting costs: how long until interest does what no price did. */
function interestAlone({ interest: t }: Messages, { position, rates }: ValuedLoan): Html | null {
  const interest = rates ? interestOf(position, rates) : null;
  if (!interest) return null;
  const { days, debt, collateral } = interest;
  return html`<p class="small soft">
    ${days === null ? t.never : t.alone(longTime(t, days))}
    ${t.rates(percent(debt, 2), percent(collateral, 2))}
  </p>`;
}

/** In the unit that fits how sure anybody can be of it. */
const longTime = (t: Messages['interest'], days: number): string => {
  if (days < 61) return t.days(Math.max(1, days));
  return days < 731 ? t.months(Math.round(days / 30.4)) : t.years(Math.round(days / 365));
};

const HOW_WE_COUNTED = 'https://akkuea.mintlify.site/backtest#how-often-xlm-fell';

const multiple = ({ direction }: Trigger, move: number) =>
  moved(direction === 'falls' ? -move : move);

function priceAfter({ prices }: ValuedLoan, trigger: Trigger, move: number): bigint {
  const today = prices.find(({ asset }) => asset === trigger.asset)?.usd ?? 0n;
  return (today * multiple(trigger, move)) / WAD;
}

function outcome(
  { loan: t }: Messages,
  position: Position,
  trigger: Trigger,
  move: number,
  plan: Plan | null,
): string {
  if (move === 0) return t.slide;
  const prices = new Map([[trigger.asset, multiple(trigger, move)]]);
  const factor = healthFactor(withPrices(position, prices));
  if (factor === null) return '';
  const says = [factor < WAD ? t.healthOpen(health(factor)) : t.healthWould(health(factor))];
  if (plan && plan.amount > 0n) {
    const planned = healthFactor(withPrices(applyPlan(position, plan), prices));
    says.push(planned === null ? t.withPlanNoDebt : t.withPlan(health(planned)));
  }
  return says.join(' ');
}

function planPanel(
  shown: Shown,
  loan: ValuedLoan,
  chosen: Trigger | undefined,
  plan: Plan,
  { wallet, work, rehearsal }: State,
): Html {
  const { m } = shown;
  const t = m.plan;
  const { position, source } = loan;
  const side = sideOf(position, plan.kind);
  const leg = side.find(({ market }) => market === plan.market);
  if (!leg) return html``;
  const decimals = decimalsOf(leg);
  const most = mostFor(position, plan);
  const after = applyPlan(position, plan);
  const [before, then] = [healthFactor(position), healthFactor(after)];
  const say = (factor: bigint | null) => (factor === null ? t.noDebt : health(factor));
  const site = siteOf(shown, loan);
  const paused = plan.kind === 'add' && source.protocol === 'blend' && !source.supplying;
  const rows: (readonly [string, string, string])[] = [[m.loan.health, say(before), say(then)]];
  if (chosen) {
    const room = roomFor(after, chosen);
    rows.push([
      m.moves.room(nameOf(loan, chosen.asset), chosen.direction === 'falls'),
      percent(chosen.distance),
      room === null ? m.loan.none : percent(room),
    ]);
  }

  return panel(
    t.title,
    t.text,
    html`${options(t.kind, [
        { text: t.repay, action: 'plan-kind', value: 'repay', on: plan.kind === 'repay' },
        { text: t.add, action: 'plan-kind', value: 'add', on: plan.kind === 'add' },
      ])}
      ${
        side.length > 1 &&
        options(
          m.loan.asset,
          side.map(({ market, asset }) => ({
            text: nameOf(loan, asset),
            action: 'plan-market',
            value: market,
            on: market === plan.market,
          })),
          'loose',
        )
      }
      <div class="amount">
        <label for="amount">${t.amount}</label>
        <div class="field">
          <input
            id="amount"
            class="number"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            data-input="amount"
            value="${plain(plan.amount, decimals)}"
          /><span class="soft">${nameOf(loan, leg.asset)}</span>
        </div>
        <input
          type="range"
          id="amount-slider"
          data-input="amount-slider"
          aria-label="${t.amount}"
          aria-valuetext="${amount(plan.amount, decimals)} ${nameOf(loan, leg.asset)}"
          min="0"
          max="1000"
          step="1"
          value="${thousandths(plan.amount, most)}"
          style="--at:${thousandths(plan.amount, most) / 10}%"
        />
      </div>
      <div class="goal">
        <span>${t.goal}</span>
        ${options(
          t.goal,
          GOALS.map((goal) => ({
            text: health(goal),
            action: 'plan-goal',
            value: goal.toString(),
            on: plan.amount > 0n && planFor(position, plan, goal).amount === plan.amount,
          })),
        )}
      </div>
      <div aria-live="polite">
        ${beforeAfter(rows, t)} ${paused && html`<p class="small">${t.notNow}</p>`}
        ${then !== null && then < WAD && html`<p class="small">${t.notEnough}</p>`}
        ${levelOf(loan) === 'unsure' && html`<p class="small">${t.oldPrice}</p>`}
      </div>
      ${
        !shown.isExample &&
        !canSign(shown, wallet) &&
        html`<div class="buttons">
            ${site !== null && outLink(site, t.go(protocolOf(loan)), 'button main')}
            <button
              type="button"
              class="button"
              data-action="rehearse"
              ${(rehearsal?.status === 'busy' || plan.amount === 0n) && trusted('disabled')}
            >
              ${rehearsal?.status === 'busy' ? m.check.asking : t.rehearse}
            </button>
          </div>
          <div aria-live="polite">${rehearsal && rehearsed(m, rehearsal)}</div>`
      }
      ${
        canSign(shown, wallet) &&
        html`<div class="buttons">
            <button
              type="button"
              class="button main"
              data-action="pay"
              ${(isBusy(work) || plan.amount === 0n) && trusted('disabled')}
            >
              ${plan.kind === 'repay' ? t.repayNow : t.addNow}
            </button>
          </div>
          ${work?.what === 'pay' && outcomeOf(m, work)}`
      }
      <p class="tiny soft">${shown.lookup.network === 'testnet' ? t.testMoney : t.text2}</p>`,
  );
}

const isBusy = (work: Work | null) =>
  work !== null && work.what !== 'practice' && !work.problem && work.hash === undefined;

/** What the contract said to a payment that nobody signed. */
function rehearsed({ plan: t, check }: Messages, rehearsal: Rehearsal): Html {
  if (rehearsal.status !== 'done') {
    if (rehearsal.status === 'busy') return html``;
    return notice(check.failed, check.failedText, 'warning');
  }
  const { answer, ledger, code } = rehearsal.rehearsed;
  const [title = '', text = ''] = {
    accepted: [t.accepted, t.acceptedText],
    short: [t.short, t.shortText],
    refused: [t.wouldRefuse, t.wouldRefuseText(code === null ? '' : ` (${code})`)],
  }[answer];
  return notice(
    title,
    `${text} ${t.rehearsedAt(String(ledger))}`,
    answer === 'accepted' ? 'info' : 'warning',
  );
}

/** How a payment or a signature is going. */
function outcomeOf(m: Messages, work: Exclude<Work, { what: 'practice' }>): Html {
  if (work.problem) return problemNotice(m, work.problem);
  if (work.hash !== undefined) {
    return notice(m.plan.done, outLink(transaction(work.hash), m.net.seeTransaction, ''));
  }
  return html`<p class="small" role="status">
    ${work.signing ? m.practice.signing : m.practice.working}
  </p>`;
}

/** Signs a repayment that waits, on testnet. Elsewhere it says where to try one. */
function netPanel(
  shown: Shown,
  loan: ValuedLoan,
  plan: Plan,
  { wallet, work, wish, nets }: State,
): Html {
  const { m, isExample, lookup } = shown;
  const t = m.net;
  if (isExample || lookup.network !== 'testnet') {
    const real = healthFactor(loan.position);
    const { protocol } = loan.source;
    return invitation(m, real === null ? undefined : { protocol, health: plain(real, 2) });
  }
  if (!canSign(shown, wallet)) return panel(t.title, t.notYours, wayIn(m));

  const mine = nets.filter(({ loan: id, owner }) => id === loan.id && owner === wallet?.address);
  const leg = sideOf(loan.position, 'repay').find(({ market }) => market === plan.market);
  const factor = healthFactor(loan.position) ?? 0n;
  // One for each amount, and on Blend another one for once a liquidation has begun.
  const fromLoan = wish.from === 'loan';
  const signatures =
    (loan.source.protocol === 'blend' ? 2 : 1) * (wish.twice || (wish.half && !fromLoan) ? 2 : 1);
  const lacks = fromLoan ? lacksFor(loan, plan) : 0n;
  const [first, second] = stepsOf({ amount: paidBy(loan, plan, wish) }, wish);
  const inAsset = (paid: bigint) =>
    leg ? `${amount(paid, decimalsOf(leg))} ${nameOf(loan, leg.asset)}` : '';
  return panel(
    t.title,
    t.text,
    html`${
      plan.kind === 'repay' && leg
        ? html`<div class="goal">
              <span>${t.from}</span>
              ${options(
                t.from,
                (['wallet', 'loan'] as const).map((from) => ({
                  text: from === 'loan' ? t.fromLoan : t.fromWallet,
                  action: 'net-from',
                  value: from,
                  on: from === wish.from,
                })),
              )}
              ${fromLoan && html`<p class="small soft">${t.fromLoanText(nameOf(loan, leg.asset))}</p>`}
              ${fromLoan && loan.source.protocol === 'xoxno' && html`<p class="small soft">${t.fromLoanLeast}</p>`}
            </div>
            <div class="goal">
              <span>${t.when}</span>
              ${options(
                t.when,
                LIMITS.map((limit) => ({
                  text: health(limit),
                  action: 'net-limit',
                  value: limit.toString(),
                  on: limit === wish.limit,
                })),
              )}
              ${wish.limit < NOT_CLOSE && html`<p class="small soft">${t.tooClose}</p>`}
            </div>
            <div class="goal">
              <span>${t.goal}</span>
              ${options(
                t.goal,
                GOALS.filter((goal) => goal > wish.limit).map((goal) => ({
                  text: health(goal),
                  action: 'net-goal',
                  value: goal.toString(),
                  on: goal === wish.goal,
                })),
              )}
            </div>
            <div class="goal">
              <span>${t.lasts}</span>
              ${options(
                t.lasts,
                LASTS.map((days) => ({
                  text: t.days(days),
                  action: 'net-days',
                  value: String(days),
                  on: days === wish.days,
                })),
              )}
            </div>
            <div class="goal">
              <span>${t.how}</span>
              ${options(
                t.how,
                [false, true].map((twice) => ({
                  text: twice ? t.inTwo : t.inOne,
                  action: 'net-steps',
                  value: twice ? 'two' : 'one',
                  on: twice === wish.twice,
                })),
              )}
            </div>
            ${
              !wish.twice &&
              !fromLoan &&
              html`<div class="goal">
                <span>${t.ifLess}</span>
                ${options(
                  t.ifLess,
                  [true, false].map((half) => ({
                    text: half ? t.half : t.nothing,
                    action: 'net-half',
                    value: half ? 'yes' : 'no',
                    on: half === wish.half,
                  })),
                )}
              </div>`
            }
            <p>
              ${
                first && second
                  ? t.summaryOfTwo(
                      wish.from,
                      [health(first.limit), inAsset(first.amount)],
                      [limitAt(second.limit), inAsset(second.amount)],
                    )
                  : t.summary(wish.from, health(wish.limit), inAsset(first?.amount ?? plan.amount))
              }
            </p>
            ${lacks === 0n && html`<p class="small soft">${lifts(m, loan.position, { ...plan, amount: first?.amount ?? plan.amount }, wish)}</p>`}
            ${wallet?.kind === 'varial' && signatures > 1 && html`<p class="small soft">${wish.twice ? t.asksForTwo(signatures) : t.asks(signatures)}</p>`}
            ${factor < wish.limit && html`<p class="small soft">${t.atOnce(health(factor))}</p>`}
            ${lacks > 0n && html`<p class="small">${t.lacks(inAsset(lacks))}</p>`}
            <div class="buttons">
              <button
                type="button"
                class="button main"
                data-action="${lacks > 0n ? 'add-reserve' : 'sign-net'}"
                ${(isBusy(work) || plan.amount === 0n) && trusted('disabled')}
              >
                ${lacks > 0n ? t.addReserve : t.sign}
              </button>
            </div>
            ${(work?.what === 'net' || work?.what === 'reserve') && outcomeOf(m, work)}`
        : html`<p>${t.onlyRepay}</p>`
    }
    ${keptNets(m, mine)}`,
  );
}

/** Where health would be after a repayment right at the limit, once prices had brought it there. */
function lifts(
  m: Messages,
  position: Position,
  plan: Plan,
  { limit, from }: Pick<Wish, 'limit' | 'from'>,
): string {
  if (from === 'loan') {
    const after = healthAfterOffset(position, plan.market, plan.amount, limit);
    return after === null ? m.net.liftsAll : m.net.lifts(health(after));
  }
  const [now, then] = [healthFactor(position), healthFactor(applyPlan(position, plan))];
  if (now === null || then === null) return m.net.liftsAll;
  // Whatever the price does to health, a repayment changes it by the same share.
  return m.net.lifts(health(mulDiv(limit, then, now, 'down')));
}

/** When a safety net can act, and for how many days. */
const LIMITS = ['1.05', '1.10', '1.20', '1.50'].map(parseWad);
const LASTS = [7, 14, 28];
/** Below this, a year of real prices went too fast for some loans: `docs/backtest.md`. */
const NOT_CLOSE = parseWad('1.10');

const thousandths = (part: bigint, whole: bigint) =>
  whole === 0n ? 0 : Number((part * 1000n + whole / 2n) / whole);

function withoutDebt({ m, elapsed }: Shown, loan: ValuedLoan): Html {
  return html`<div class="head">
      ${levelTag('none', m.level.none)}
      <h1 tabindex="-1">${m.loan.noDebt}</h1>
      <p class="lead">${m.loan.noDebtText}</p>
    </div>
    ${valuedHoldings(m, loan, elapsed)}`;
}

export function unpricedPage({ m }: Shown, loan: UnpricedLoan): Html {
  const t = m.unpricedLoan;
  return html`<div class="head">
      ${levelTag('unsure', m.unpriced)}
      <h1 tabindex="-1">${t.title}</h1>
      <p class="lead">${t.lead(nameOf(loan, loan.asset))}</p>
      <div class="buttons">
        <button type="button" class="button main" data-action="read-again">
          ${m.failed.again}
        </button>
      </div>
    </div>
    ${notice(t.note, t.noteText)} ${bareHoldings(m, loan)}`;
}
