import {
  healthFactor,
  mulDiv,
  total,
  WAD,
  type Holding,
  type Holdings,
  type Leg,
} from '@akkuea/safer-core';
import type { UnpricedLoan, ValuedLoan } from '../../shared/loans.ts';
import { amount, health, percent, price, usd } from '../format.ts';
import { html, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import { decimalsOf, disagrees } from '../risk.ts';
import { nameOf } from '../state.ts';
import { assetTag, panel } from './parts.ts';

const table = (heads: readonly string[], body: Html[]) =>
  html`<table class="stacks">
    <thead>
      <tr>
        ${heads.map((head) => html`<th scope="col">${head}</th>`)}
      </tr>
    </thead>
    <tbody>
      ${body}
    </tbody>
  </table>`;

const group = (name: string, columns: number, rows: Html[]) =>
  rows.length === 0
    ? []
    : [
        html`<tr class="group">
          <th scope="rowgroup" colspan="${columns}">${name}</th>
        </tr>`,
        ...rows,
      ];

/** Every asset, what it is worth and what it counts for, down to the health factor. */
/** A share is a rule and not a promise, so it is rounded to the nearest tenth of a percent. */
const HALF = WAD / 2000n;

export function valuedHoldings(m: Messages, loan: ValuedLoan, elapsed: number): Html {
  const t = m.holdings;
  const { position, prices, ledger } = loan;
  const row = (leg: Leg) => {
    const quote = prices.find(({ asset }) => asset === leg.asset);
    const age = quote ? ledger.closedAt - quote.observedAt + elapsed : 0;
    const share = leg.value === 0n ? 0n : mulDiv(leg.weighted, WAD, leg.value, 'down');
    return html`<tr>
      <td>${assetTag(nameOf(loan, leg.asset))}</td>
      <td data-label="${t.amount}" class="number">${amount(leg.amount, decimalsOf(leg))}</td>
      <td data-label="${t.price}">
        <span
          ><span class="number">${quote ? price(quote.usd) : ''}</span>
          <small>${m.ago(age)}</small></span
        >
      </td>
      <td data-label="${t.value}" class="number">${usd(leg.value)}</td>
      <td data-label="${t.share}" class="number">${percent(share + HALF)}</td>
      <td data-label="${t.counts}" class="number">${usd(leg.weighted)}</td>
    </tr>`;
  };
  const result = healthFactor(position);
  const sum = (legs: readonly Leg[]) => usd(total(legs, 'weighted'));
  const source =
    loan.source.protocol === 'blend'
      ? t.ours
      : disagrees(loan) || !('reportedHealth' in loan)
        ? null
        : t.same;
  return panel(
    result === null ? t.has : t.made,
    result === null ? null : t.madeText,
    html`${table(
      [t.asset, t.amount, t.price, t.value, t.share, t.counts],
      [
        ...group(t.collateral, 6, position.collateral.map(row)),
        ...group(t.debt, 6, position.debt.map(row)),
        ...(result === null
          ? []
          : [
              html`<tr class="result">
                <td colspan="5" class="number">
                  ${sum(position.collateral)} ÷ ${sum(position.debt)}
                </td>
                <td class="number">${health(result, 4)}</td>
              </tr>`,
            ]),
      ],
    )}
    ${result !== null && source !== null && html`<p class="small soft">${source}</p>`}`,
  );
}

/** Only amounts, for when the protocol has no price. */
export function bareHoldings(m: Messages, loan: UnpricedLoan): Html {
  const t = m.holdings;
  const row = (holding: Holding) =>
    html`<tr>
      <td>${assetTag(nameOf(loan, holding.asset))}</td>
      <td data-label="${t.amount}" class="number">${amount(holding.amount, 4)}</td>
    </tr>`;
  const { collateral, debt }: Holdings = loan.holdings;
  return panel(
    t.has,
    null,
    table(
      [t.asset, t.amount],
      [...group(t.collateral, 2, collateral.map(row)), ...group(t.debt, 2, debt.map(row))],
    ),
  );
}
