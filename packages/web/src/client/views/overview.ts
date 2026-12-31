import { healthFactor, mulDiv, total, WAD, type Leg } from '@akkuea/safer-core';
import type { Loan, UnpricedLoan, ValuedLoan } from '../../shared/loans.ts';
import { fallOf } from '../fall.ts';
import { amount, health, percent, price, usd } from '../format.ts';
import { html, type Html } from '../html.ts';
import {
  applyPlan,
  byReach,
  byUrgency,
  decimalsOf,
  firstPlan,
  levelOf,
  roomFor,
  triggers,
  type Trigger,
} from '../risk.ts';
import { hrefOf } from '../route.ts';
import { BLEND, nameOf, protocolOf, titleOf, type Shown } from '../state.ts';
import { drawing, figures, levelTag, notice, panel } from './parts.ts';

const isValued = (loan: Loan): loan is ValuedLoan => loan.status === 'valued';

/** A share as a height. Pixels need no more than a `number`. */
export const height = (share: bigint | null): number =>
  share === null ? 1 : Number(share) / Number(WAD);

/** How a price moves, such as `XLM can fall 3.2%`. */
export const moveText = ({ m }: Shown, loan: Loan, { asset, direction, distance }: Trigger) =>
  m.moves.can(nameOf(loan, asset), direction === 'falls', percent(distance));

/** Every loan of an address, the most urgent first. */
export function overview(shown: Shown): Html {
  const { m, lookup } = shown;
  const t = m.overview;
  const valued = lookup.loans.filter(isValued).sort(byUrgency);
  const unpriced = lookup.loans.filter((loan) => !isValued(loan));
  const drawn = valued.filter((loan) => levelOf(loan) !== 'none');
  return html`${headline(shown, valued)} ${valued.length > 0 && sums(shown, valued)}
  ${unpriced.length > 0 && html`<p class="small soft">${t.unpricedToo}</p>`}
  ${
    drawn.length > 0 &&
    html`<div class="two">
      ${panel(
        t.drawing,
        t.drawingText,
        html`<div>
            ${drawing(
              {
                kind: 'loans',
                alt: m.drawing.allLoans,
                stacks: drawn.map((loan) => ({
                  now: roomHeight(loan),
                  dim: levelOf(loan) === 'unsure',
                })),
              },
              'loans',
            )}
            <div class="captions">
              ${drawn.map(
                (loan) =>
                  html`<a href="${hrefTo(shown, loan)}"
                    ><b class="number">${roomText(shown, loan)}</b
                    ><span class="tiny soft">${titleOf(shown, loan)}</span></a
                  >`,
              )}
            </div>
          </div>
          <p class="tiny soft">${t.separate}</p>`,
      )}
      ${triggerPanel(shown, drawn)}
    </div>`
  }
  ${table(shown, valued, unpriced)}
  ${lookup.leftOut > 0 && html`<p class="small soft">${t.leftOut(lookup.leftOut)}</p>`}
  ${notice(
    t.onlyTitle,
    html`${t.onlyText}
      <a href="${BLEND}" rel="noopener noreferrer" target="_blank">${m.nothing.openBlend}</a>`,
  )}`;
}

const hrefTo = ({ of }: Shown, { id }: Loan) => hrefOf({ page: 'loan', of, loan: id });

function headline(shown: Shown, loans: readonly ValuedLoan[]): Html {
  const { m, lookup, of } = shown;
  const t = m.overview;
  const [loan] = loans;
  if (!loan) {
    const [first] = lookup.loans;
    if (first?.status !== 'unpriced') return html``;
    return html`<div class="head">
      ${levelTag('unsure', m.unpriced)}
      <h1 tabindex="-1">${m.unpricedLoan.title}</h1>
      <p class="lead">${m.unpricedLoan.lead(nameOf(first, first.asset))}</p>
    </div>`;
  }
  const title = titleOf(shown, loan);
  const level = levelOf(loan);
  return html`<div class="head ${level === 'open' && 'alarm'}">
    ${levelTag(level, m.level[level])}
    <h1 tabindex="-1">${lookup.loans.length === 1 ? t.alone(title) : t.first(title)}</h1>
    <p class="lead">${advice(shown, loan)}</p>
    <div class="buttons">
      <a class="button main" href="${hrefTo(shown, loan)}">${t.open(title)}</a>
      ${
        level !== 'none' &&
        html`<a class="button" href="${hrefOf({ page: 'scenario', of })}">${t.test}</a> ${
            fallOf(loan) &&
            html`<a class="button" href="${hrefOf({ page: 'tower', of, loan: loan.id })}"
              >${m.tower.view}</a
            >`
          }`
      }
    </div>
  </div>`;
}

function advice(shown: Shown, loan: ValuedLoan): string {
  const { m } = shown;
  const t = m.overview;
  const level = levelOf(loan);
  if (level === 'none') return m.loan.noDebtText;
  if (level === 'open') return t.openNow;
  const [nearest] = triggers(loan);
  if (!nearest) return t.noTrigger;
  const says = [t.room(moveText(shown, loan, nearest))];
  if (level === 'unsure') says.push(t.unsure);
  const plan = firstPlan(loan.position);
  const leg = loan.position.debt.find(({ market }) => market === plan?.market);
  if (plan && leg && plan.amount > 0n) {
    const room = roomFor(applyPlan(loan.position, plan), nearest);
    if (room !== null) {
      says.push(
        t.remedy(amount(plan.amount, decimalsOf(leg)), nameOf(loan, leg.asset), percent(room)),
      );
    }
  }
  return says.join(' ');
}

function sums(shown: Shown, loans: readonly ValuedLoan[]): Html {
  const { m } = shown;
  const t = m.overview;
  const add = (side: (loan: ValuedLoan) => readonly Leg[]) =>
    loans.reduce((sum, loan) => sum + total(side(loan), 'value'), 0n);
  const collateral = add(({ position }) => position.collateral);
  const debt = add(({ position }) => position.debt);
  const [first] = loans;
  const [nearest] = first ? triggers(first) : [];
  const own = collateral - debt;
  return figures([
    [t.collateral, usd(collateral), t.inLoans(loans.length)],
    [
      t.debt,
      usd(debt),
      collateral > 0n ? t.shareOf(percent(mulDiv(debt, WAD, collateral, 'up'), 0)) : '',
    ],
    [t.yours, own < 0n ? `−${usd(-own)}` : usd(own), t.atPrices],
    [
      t.nearest,
      first && levelOf(first) === 'open'
        ? m.loan.passed
        : nearest
          ? percent(nearest.distance)
          : m.loan.none,
      first && nearest ? `${nameOf(first, nearest.asset)} · ${titleOf(shown, first)}` : '',
    ],
  ]);
}

/** How tall to draw a loan, by its nearest price. */
function roomHeight(loan: ValuedLoan): number {
  if (levelOf(loan) === 'open') return 0;
  const [nearest] = triggers(loan);
  return height(nearest?.distance ?? null);
}

function roomText({ m }: Shown, loan: ValuedLoan): string {
  if (levelOf(loan) === 'open') return percent(0n);
  const [nearest] = triggers(loan);
  return nearest ? percent(nearest.distance) : m.loan.none;
}

/** Everything that would start a liquidation in some loans, what to watch first on top. */
export function triggerPanel(shown: Shown, loans: readonly ValuedLoan[]): Html {
  const { m } = shown;
  const all = loans
    .flatMap((loan) => triggers(loan).map((trigger) => ({ loan, trigger })))
    .sort((a, b) => byReach(a.trigger, b.trigger));
  const open = loans.filter((loan) => levelOf(loan) === 'open');
  const of = (loan: ValuedLoan) =>
    loans.length > 1 && html`<span class="soft">· ${titleOf(shown, loan)}</span>`;
  return panel(
    m.triggers.title,
    m.triggers.text,
    all.length + open.length === 0
      ? html`<p class="small">${m.triggers.none}</p>`
      : html`<ul class="triggers">
          ${open.map(
            (loan) =>
              html`<li>
                <span
                  ><span>${m.level.open} ${of(loan)}</span
                  ><span class="number">${percent(0n)}</span></span
                >
              </li>`,
          )}
          ${all.map(({ loan, trigger: { asset, direction, distance } }) => {
            const share = Math.min(1, height(distance));
            return html`<li>
              <span
                ><span
                  >${m.moves.happens(nameOf(loan, asset), direction === 'falls')} ${of(loan)}</span
                ><span class="number">${percent(distance)}</span></span
              ><span class="bar ${share < 0.05 && 'near'}"
                ><span style="width:${(Math.max(0.01, share) * 100).toFixed(1)}%"></span
              ></span>
            </li>`;
          })}
        </ul>`,
  );
}

function table(
  shown: Shown,
  valued: readonly ValuedLoan[],
  unpriced: readonly UnpricedLoan[],
): Html {
  const { m } = shown;
  const c = m.overview.columns;
  const name = (loan: Loan) =>
    html`<td>
      <a class="loan-link" href="${hrefTo(shown, loan)}"
        >${titleOf(shown, loan)}
        ${shown.isExample && html`<span class="soft">${protocolOf(loan)}</span>`}</a
      >
    </td>`;
  const row = (loan: ValuedLoan) => {
    const level = levelOf(loan);
    const [nearest] = triggers(loan);
    const factor = healthFactor(loan.position);
    return html`<tr>
      ${name(loan)}
      <td data-label="${c.state}" class="words">${levelTag(level, m.level[level])}</td>
      <td data-label="${c.room}">
        ${
          nearest
            ? html`<span
                ><span class="number">${percent(nearest.distance)}</span>
                <small
                  >${m.moves.happens(nameOf(loan, nearest.asset), nearest.direction === 'falls')}</small
                ></span
              >`
            : '–'
        }
      </td>
      <td data-label="${c.price}" class="number">
        ${nearest ? price(nearest.price, nearest.direction === 'falls' ? 'up' : 'down') : '–'}
      </td>
      <td data-label="${c.health}" class="number">${factor === null ? '–' : health(factor)}</td>
      <td data-label="${c.debt}" class="number">${usd(total(loan.position.debt, 'value'))}</td>
    </tr>`;
  };
  return panel(
    m.overview.sideBySide,
    null,
    html`<table class="stacks">
      <thead>
        <tr>
          ${[c.loan, c.state, c.room, c.price, c.health, c.debt].map(
            (head) => html`<th scope="col" class="${head === c.state && 'words'}">${head}</th>`,
          )}
        </tr>
      </thead>
      <tbody>
        ${valued.map(row)}
        ${unpriced.map(
          (loan) =>
            html`<tr>
              ${name(loan)}
              <td data-label="${c.state}" class="words">${levelTag('unsure', m.unpriced)}</td>
              <td data-label="${c.room}">–</td>
              <td data-label="${c.price}">–</td>
              <td data-label="${c.health}">–</td>
              <td data-label="${c.debt}">–</td>
            </tr>`,
        )}
      </tbody>
    </table>`,
  );
}
