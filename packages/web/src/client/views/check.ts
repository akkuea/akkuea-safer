import { formatWad } from '@akkuea/safer-core';
import { agrees, type Check, type PoolAnswer } from '../../shared/check.ts';
import type { ValuedLoan } from '../../shared/loans.ts';
import { html, trusted, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import type { Checking } from '../state.ts';
import { notice, panel } from './parts.ts';

/** Compares the loan on screen with its contract, for whoever does not take our word for it. */
export function checkPanel(m: Messages, { source }: ValuedLoan, checking: Checking | null): Html {
  const t = m.check;
  const isBusy = checking?.status === 'busy';
  return panel(
    t.title,
    source.protocol === 'xoxno' ? t.xoxno : t.blend,
    html`<div class="buttons">
        <button type="button" class="button" data-action="check" ${isBusy && trusted('disabled')}>
          ${isBusy ? t.asking : checking ? t.again : t.ask}
        </button>
      </div>
      <div aria-live="polite">
        ${checking?.status === 'failed' && notice(t.failed, t.failedText, 'warning')}
        ${checking?.status === 'done' && answer(m, checking.check, checking.took)}
      </div>`,
  );
}

function answer({ check: t }: Messages, check: Check, took: number): Html {
  if (check.protocol === 'none') return html`<p>${t.nothing}</p>`;
  const says: Record<PoolAnswer, string> = {
    allowed: t.allowed,
    refused: t.refused,
    unclear: t.unclear,
  };
  const rows: readonly (readonly [string, string])[] =
    check.protocol === 'xoxno'
      ? [
          ['Safer', formatWad(check.safer, 18)],
          [t.contract, formatWad(check.contract, 18)],
        ]
      : (
          [
            [check.limit, check.atLimit],
            [check.limit + 1n, check.pastLimit],
          ] as const
        ).map(([units, said]) => [
          `${check.action === 'borrow' ? t.borrow : t.withdraw} ${inFull(units, check.decimals)} ${check.asset}`,
          says[said],
        ]);
  const verdict = agrees(check);
  const seconds = (took / 1000).toFixed(1);
  return html`<dl class="figures count-2 proof">
      ${rows.map(
        ([name, value]) =>
          html`<div>
            <dt>${name}</dt>
            <dd class="number">${value}</dd>
          </div>`,
      )}
    </dl>
    <p class="verdict">
      <strong
        >${
          verdict === null
            ? t.inconclusive
            : verdict
              ? check.protocol === 'xoxno'
                ? t.equal
                : t.exact
              : t.different
        }</strong
      >
      <span class="soft">${t.when(String(check.ledger), seconds)}</span>
    </p>`;
}

/** Every digit of an amount, because the last one is the point. */
function inFull(units: bigint, decimals: number): string {
  const digits = units.toString().padStart(decimals + 1, '0');
  return decimals === 0 ? digits : `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}
