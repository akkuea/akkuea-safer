import { healthFactor, parseWad, WAD, withPrices, type Price } from '@akkuea/safer-core';
import type { ValuedLoan } from '../../shared/loans.ts';
import { health, percent, price } from '../format.ts';
import { html, type Html } from '../html.ts';
import { byUrgency, levelOf, roomFor, triggers } from '../risk.ts';
import { hrefOf } from '../route.ts';
import { nameOf, titleOf, type Shown, type State } from '../state.ts';
import { height } from './overview.ts';
import { beforeAfter, drawing, legend, options, panel, slider } from './parts.ts';

const isDollar = ({ usd }: Price) => usd > parseWad('0.97') && usd < parseWad('1.03');

/** The loans that a price can change. */
export const movable = ({ lookup }: Shown): ValuedLoan[] =>
  lookup.loans
    .filter((loan) => loan.status === 'valued')
    .filter((loan) => levelOf(loan) !== 'none')
    .sort(byUrgency);

/** Every asset of some loans, once, with the price of the first loan that has it. */
const assetsOf = (loans: readonly ValuedLoan[]) =>
  [
    ...new Map(
      loans
        .flatMap((loan) =>
          loan.prices.map(
            (quote) => [quote.asset, { quote, name: nameOf(loan, quote.asset) }] as const,
          ),
        )
        .reverse(),
    ).values(),
  ].reverse();

/** A fall of every asset but dollars, for a button. */
export const fallOf = (shown: Shown, hundredths: number): Record<string, number> =>
  Object.fromEntries(
    assetsOf(movable(shown))
      .filter(({ quote }) => !isDollar(quote))
      .map(({ quote }) => [quote.asset, -hundredths]),
  );

export function scenario(shown: Shown, changes: State['scenario']): Html {
  const { m, of } = shown;
  const t = m.scenario;
  const loans = movable(shown);
  const multiples = new Map(
    Object.entries(changes).map(([asset, change]) => [asset, (WAD * BigInt(100 + change)) / 100n]),
  );
  const results = loans.map((loan) => {
    const after = withPrices(loan.position, multiples);
    const [nearest] = triggers(loan);
    const room = nearest ? roomFor(after, nearest) : null;
    // Still measured in layers of today's price, so that what is lost and what is left add up.
    const scale = multiples.get(nearest?.asset ?? '') ?? WAD;
    const factor = healthFactor(after);
    const open = factor !== null && factor < WAD;
    return {
      loan,
      factor,
      open,
      before: levelOf(loan) === 'open' ? 0n : (nearest?.distance ?? null),
      room: open ? 0n : room === null ? null : (room * scale) / WAD,
    };
  });
  const fallen = results.filter(({ open }) => open);
  const isMoved = Object.values(changes).some((change) => change !== 0);
  const [only] = fallen;
  const title = !isMoved
    ? t.start
    : fallen.length > 1
      ? t.many(fallen.length, loans.length)
      : only
        ? t.one(titleOf(shown, only.loan))
        : t.none;
  const same = (wanted: Record<string, number>) =>
    assetsOf(loans).every(({ quote: { asset } }) => (changes[asset] ?? 0) === (wanted[asset] ?? 0));

  return html`<div class="head">
      <h1 tabindex="-1" aria-live="polite">${title}</h1>
      <p class="lead">${t.lead}</p>
    </div>
    <div class="two flip">
      ${panel(
        t.prices,
        t.pricesText,
        html`<div class="goal">
            <span>${t.presets}</span>
            ${options(
              t.presets,
              (
                [
                  [t.today, '0'],
                  ['−10%', '10'],
                  ['−30%', '30'],
                ] as const
              ).map(([text, value]) => ({
                text,
                action: 'fall-together',
                value,
                on: same(fallOf(shown, Number(value))),
              })),
            )}
          </div>
          ${assetsOf(loans).map(({ quote, name }) => {
            const change = changes[quote.asset] ?? 0;
            const most = isDollar(quote) ? 20 : 60;
            const sign = change > 0 ? '+' : change < 0 ? '−' : '';
            const after = (quote.usd * BigInt(100 + change)) / 100n;
            return slider({
              id: `scenario-${quote.asset}`,
              label: name,
              value: `${sign}${Math.abs(change)}% · ${price(after)}`,
              min: -most,
              max: most,
              step: 1,
              at: change,
            });
          })}`,
      )}
      ${panel(
        t.left,
        null,
        html`<div>
            ${drawing(
              {
                kind: 'loans',
                alt: m.drawing.allLoans,
                stacks: results.map(({ loan, before, room }) => ({
                  now: height(room),
                  was: height(before),
                  dim: levelOf(loan) === 'unsure',
                })),
              },
              'scenario',
            )}
            <div class="captions">
              ${results.map(
                ({ loan, room }) =>
                  html`<a href="${hrefOf({ page: 'loan', of, loan: loan.id })}"
                    ><b class="number">${room === null ? m.loan.none : percent(room)}</b
                    ><span class="tiny soft">${titleOf(shown, loan)}</span></a
                  >`,
              )}
            </div>
          </div>
          ${legend([
            ['left', m.drawing.left],
            ['lost', m.drawing.lost],
          ])}
          <div aria-live="polite">
            ${beforeAfter(
              results.map(({ loan, factor }) => [
                t.health(titleOf(shown, loan)),
                health(healthFactor(loan.position) ?? 0n),
                health(factor ?? 0n),
              ]),
              m.plan,
            )}
          </div>`,
      )}
    </div>
    <p class="small soft">${t.caution}</p>`;
}
