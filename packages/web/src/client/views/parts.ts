import type { Drawing } from '../drawing.ts';
import { html, trusted, type Child, type Html } from '../html.ts';
import type { Level } from '../risk.ts';

/** Drawn on a grid of 20. */
const ICONS = {
  look: '<circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2L17 17"/>',
  play: '<path d="M5 3.8v12.4L16 10z"/>',
  layers: '<path d="M4 4h8v3.5H4zM4 7.5h9.5V12H4zM4 12h11.5v4.5H4z"/>',
  mix: '<path d="M3 6h7M14 6h3M3 14h3M10 14h7"/><circle cx="12" cy="6" r="2"/><circle cx="8" cy="14" r="2"/>',
  rule: '<path d="M3 13L13 3l4 4L7 17zM6 10l1.5 1.5M8.5 7.5L10 9M11 5l1.5 1.5"/>',
  again:
    '<path d="M16 6v4h-4M4 14v-4h4M15.3 10A5.5 5.5 0 0 0 5.6 6.8M4.7 10a5.5 5.5 0 0 0 9.7 3.2"/>',
  out: '<path d="M8 4H4v12h12v-4M11 4h5v5M16 4l-7 7"/>',
  sound:
    '<path d="M3.5 7.8v4.4h3l4 3.3v-11l-4 3.3zM13.2 7.4a3.7 3.7 0 0 1 0 5.2M15.4 5a7 7 0 0 1 0 10"/>',
  sun: '<circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"/>',
  moon: '<path d="M16 11.8A6.8 6.8 0 0 1 8.2 4a6.5 6.5 0 1 0 7.8 7.8z"/>',
  info: '<circle cx="10" cy="10" r="7"/><path d="M10 9.2V14M10 6.4v.1"/>',
  warning: '<path d="M10 3.5l7.5 13h-15zM10 8.5v3.5M10 14v.1"/>',
} as const;

export const icon = (name: keyof typeof ICONS): Html =>
  html`<svg class="icon" viewBox="0 0 20 20" aria-hidden="true">${trusted(ICONS[name])}</svg>`;

/** Every state has its own shape, so that nobody depends on the color. */
const MARKS: Record<Level, string> = {
  open: '<path d="M0 0h16v16H0z"/>',
  edge: '<path d="M8 1l8 14H0z"/>',
  close: '<path class="hollow" d="M8 3l6 11H2z"/>',
  room: '<path class="hollow" d="M2 2h12v12H2z"/>',
  unsure: '<path d="M1 7h14v2H1z"/>',
  none: '<circle class="hollow" cx="8" cy="8" r="6"/>',
};

export const levelMark = (level: Level): Html =>
  html`<svg class="mark level-${level}" viewBox="0 0 16 16" aria-hidden="true">
    ${trusted(MARKS[level])}
  </svg>`;

export const levelTag = (level: Level, text: string): Html =>
  html`<span class="level level-${level}">${levelMark(level)}${text}</span>`;

export const drawing = (drawn: Drawing, key: string): Html =>
  html`<safer-drawing data-key="${key}" drawing="${JSON.stringify(drawn)}"></safer-drawing>`;

/** A row of up to four figures, each with a line under it. */
export const figures = (
  list: readonly (readonly [name: string, value: string, note?: string])[],
): Html =>
  html`<dl class="figures count-${list.length}">
    ${list.map(
      ([name, value, note = '']) =>
        html`<div>
          <dt>${name}</dt>
          <dd class="number">${value}</dd>
          <dd class="note-line">${note}</dd>
        </div>`,
    )}
  </dl>`;

export const notice = (title: string, text: Child, kind: 'info' | 'warning' = 'info'): Html =>
  html`<div class="notice ${kind}" ${kind === 'warning' && trusted('role="alert"')}>
    ${icon(kind)}<strong>${title}</strong>
    <p>${text}</p>
  </div>`;

export const panel = (title: string, text: string | null, content: Child): Html =>
  html`<section class="panel">
    <header>
      <h2>${title}</h2>
      ${text !== null && html`<p class="small soft">${text}</p>`}
    </header>
    ${content}
  </section>`;

/** What the colors of a drawing mean. */
export const legend = (
  entries: readonly (readonly [kind: 'left' | 'old' | 'lost' | 'gained', text: string])[],
): Html =>
  html`<ul class="legend">
    ${entries.map(([kind, text]) => html`<li><i class="swatch ${kind}"></i>${text}</li>`)}
  </ul>`;

export interface Slider {
  readonly id: string;
  readonly label: string;
  /** The value in words, for the eye and for a screen reader. */
  readonly value: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly at: number;
}

export function slider({ id, label, value, min, max, step, at }: Slider): Html {
  const share = ((at - min) / (max - min)) * 100;
  return html`<div class="slider">
    <div class="slider-label">
      <label for="${id}">${label}</label><output class="number" for="${id}">${value}</output>
    </div>
    <input
      type="range"
      id="${id}"
      data-input="${id}"
      min="${min}"
      max="${max}"
      step="${step}"
      value="${at}"
      aria-valuetext="${value}"
      style="--at:${share.toFixed(1)}%"
    />
  </div>`;
}

export interface Option {
  readonly text: string;
  readonly action: string;
  readonly value: string;
  readonly on: boolean;
}

/** Buttons of which one is pressed. */
export const options = (
  label: string,
  list: readonly Option[],
  look: 'joined' | 'loose' = 'joined',
): Html =>
  html`<div class="options ${look}" role="group" aria-label="${label}">
    ${list.map(
      ({ text, action, value, on }) =>
        html`<button
          type="button"
          class="${look === 'loose' ? 'button' : ''}"
          data-action="${action}"
          data-value="${value}"
          aria-pressed="${on ? 'true' : 'false'}"
        >
          ${text}
        </button>`,
    )}
  </div>`;

/** Values before and after something, side by side. */
export const beforeAfter = (
  rows: readonly (readonly [name: string, before: string, after: string])[],
  labels: { before: string; after: string },
): Html =>
  html`<dl class="change">
    ${rows.map(
      ([name, before, after]) =>
        html`<div>
          <dt>${name}</dt>
          <dd class="number soft"><span class="hidden">${labels.before} </span>${before}</dd>
          <dd class="arrow" aria-hidden="true">→</dd>
          <dd class="number"><span class="hidden">${labels.after} </span>${after}</dd>
        </div>`,
    )}
  </dl>`;

/** An asset, with its first letter in place of a logo that is not ours to use. */
export const assetTag = (name: string): Html =>
  html`<span class="asset"><i aria-hidden="true">${name.slice(0, 1)}</i>${name}</span>`;

export const outLink = (href: string, text: string, look = 'button'): Html =>
  html`<a class="${look}" href="${href}" target="_blank" rel="noopener noreferrer"
    >${text} ${icon('out')}</a
  >`;
