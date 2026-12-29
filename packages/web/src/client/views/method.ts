import { exampleLookup } from '../example.ts';
import { html, type Html } from '../html.ts';
import { messagesOf, type State } from '../state.ts';
import { valuedHoldings } from './holdings.ts';
import { limits, protocols } from './home.ts';

export function method(state: State): Html {
  const m = messagesOf(state);
  const t = m.method;
  const [loan] = exampleLookup(0).loans;
  const chapters: readonly (readonly [string, Html])[] = [
    ...(loan?.status === 'valued'
      ? [
          [
            t.example,
            html`<div class="column">
              ${valuedHoldings(m, loan, 0)}
              <p class="small soft">${m.example.text}</p>
            </div>`,
          ] as const,
        ]
      : []),
    [t.sources, protocols(m)],
    [t.rounding, html`<p class="soft">${t.roundingText}</p>`],
    [t.privacy, html`<p class="soft">${t.privacyText}</p>`],
    [t.signing, html`<p class="soft">${t.signingText}</p>`],
    [m.home.limits, limits(m)],
  ];
  return html`<div class="wrap page-title">
      <h1 tabindex="-1">${t.title}</h1>
      <p class="lead">${t.lead}</p>
    </div>
    <div class="wrap">
      ${chapters.map(
        ([title, content]) =>
          html`<section class="chapter">
            <h2>${title}</h2>
            ${content}
          </section>`,
      )}
    </div>`;
}
