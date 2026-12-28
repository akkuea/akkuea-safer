import { WAD } from '@akkuea/safer-core';
import type { ValuedLoan } from '../../shared/loans.ts';
import { costAt, positionAt } from '../cost.ts';
import { percent, price, usd } from '../format.ts';
import { html, type Html } from '../html.ts';
import { levelOf, type Trigger } from '../risk.ts';
import { nameOf, type Shown } from '../state.ts';
import { figures, panel } from './parts.ts';

/** What the price slider says: how far the price went, and where that leaves it. */
export interface Moved {
  readonly share: bigint;
  readonly price: bigint;
}

/** What the borrower would lose, from the moment that a liquidation can start. */
export function costPanel(
  { m }: Shown,
  loan: ValuedLoan,
  trigger: Trigger | undefined,
  moved: Moved,
): Html {
  const t = m.cost;
  const isOpen = levelOf(loan) === 'open';
  const position = isOpen ? loan.position : positionAt(loan, trigger, moved.share);
  const cost = costAt(loan, position);
  if (!cost) return html``;

  const when = ((): string => {
    if (isOpen) return t.now;
    if (!trigger) return t.evenly;
    const name = nameOf(loan, trigger.asset);
    return moved.share > trigger.distance
      ? t.past(name, price(moved.price))
      : t.start(name, price(trigger.price, trigger.direction === 'falls' ? 'up' : 'down'));
  })();
  if (cost.held < cost.owed) return panel(t.title, when, html`<p>${t.under}</p>`);

  const { early, lost, repaid, taken, held, owed } = cost;
  const share = t.share(percent((lost * WAD) / held));
  const rest = [
    [t.repaid, usd(repaid), t.of(usd(owed))],
    [t.taken, usd(taken), t.of(usd(held))],
  ] as const;
  return panel(
    t.title,
    `${when} ${t.how}`,
    html`<div aria-live="polite">
        ${figures(
          early === undefined
            ? [[t.upTo, usd(lost), share], ...rest]
            : [[t.lose, usd(early), t.early], [t.lose, usd(lost), t.late], ...rest],
        )}
      </div>
      <p class="small soft">${early === undefined ? t.xoxno : t.blend}</p>`,
  );
}
