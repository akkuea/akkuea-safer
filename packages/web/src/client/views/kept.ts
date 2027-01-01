import { amount, limitAt } from '../format.ts';
import { html, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import { hrefOf } from '../route.ts';
import type { KeptNet } from '../testnet.ts';

/** The safety nets that somebody signed in this browser, each with its page. */
export function keptNets({ net: t }: Messages, nets: readonly KeptNet[]): Html | null {
  if (nets.length === 0) return null;
  const now = ({ cancelled, hash }: KeptNet) =>
    cancelled !== undefined ? t.cancelled : hash === undefined ? t.kept : t.keptUsed;
  return html`<ul class="kept">
    ${nets.map(
      (kept) =>
        html`<li>
          <a
            class="loan-link"
            href="${hrefOf({ page: 'net', net: kept.net, ...(kept.then !== undefined && { then: kept.then }) })}"
            >${t.keptLine(limitAt(kept.limit), `${amount(kept.amount, 2)} ${kept.asset}`)}</a
          ><span class="small soft">${now(kept)}</span>
        </li>`,
    )}
  </ul>`;
}
