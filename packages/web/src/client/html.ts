/** Markup that is safe to put in a page. Only {@link html} and {@link trusted} make it. */
export class Html {
  readonly text: string;

  constructor(text: string) {
    this.text = text;
  }
}

export type Child = Html | string | number | false | null | undefined | readonly Child[];

/** A template whose values are escaped, unless they are markup themselves. */
export const html = (strings: TemplateStringsArray, ...values: Child[]): Html =>
  new Html(strings.reduce((text, string, index) => text + render(values[index - 1]) + string));

/** Markup written in this repository. Never pass it anything that came from outside. */
export const trusted = (text: string): Html => new Html(text);

function render(child: Child): string {
  if (typeof child === 'string' || typeof child === 'number') return escape(String(child));
  if (child instanceof Html) return child.text;
  return child ? child.map(render).join('') : '';
}

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escape = (text: string) => text.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? '');
