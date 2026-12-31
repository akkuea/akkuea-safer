import { fileURLToPath } from 'node:url';
import menu from '../docs.json' with { type: 'json' };

export const root = fileURLToPath(new URL('../..', import.meta.url));
export const REPO = 'https://github.com/akkuea/akkuea-safer';

export interface Page {
  /** Its name in the menu, which is its file without `.md`. */
  readonly name: string;
  readonly title: string;
  readonly description: string;
  /** What comes after the front matter. */
  readonly body: string;
}

/** The menu of the documentation, with what each page says about itself. */
export const readGroups = (): Promise<{ name: string; pages: Page[] }[]> =>
  Promise.all(
    menu.navigation.groups.map(async ({ group, pages }) => ({
      name: group,
      pages: await Promise.all(pages.map(readPage)),
    })),
  );

export async function readPage(name: string): Promise<Page> {
  return { name, ...parsePage(await Bun.file(`${root}/docs/${name}.md`).text()) };
}

export function parsePage(text: string): Omit<Page, 'name'> {
  const [, front = '', body = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
  const said = (Bun.YAML.parse(front) ?? {}) as Partial<Record<string, unknown>>;
  const textOf = (field: string) => {
    const value = said[field];
    return typeof value === 'string' ? value : '';
  };
  return { title: textOf('title'), description: textOf('description'), body };
}

/** A page without its code, which can hold anything. */
export const withoutCode = (markdown: string): string =>
  markdown.replaceAll(/^(\s*)```[\s\S]*?^\1```$/gm, '').replaceAll(/`[^`\n]*`/g, '');

/**
 * What the headings of a page are called in an address. One with a dot inside a word is left out, because
 * GitHub and Mintlify do not agree on its name.
 */
export function anchorsOf(markdown: string): Set<string> {
  const anchors = new Set<string>();
  const prose = markdown.replaceAll(/^```[\s\S]*?^```$/gm, '');
  for (const [, heading = ''] of prose.matchAll(/^#{1,6} (.+)$/gm)) {
    if (/\w\.\w/.test(heading)) continue;
    const name = heading
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}_\- ]/gu, '')
      .replaceAll(' ', '-');
    let unique = name;
    for (let count = 1; anchors.has(unique); count++) unique = `${name}-${count}`;
    anchors.add(unique);
  }
  return anchors;
}

/** The text and the target of every link and picture. */
export const linksOf = (markdown: string): { text: string; to: string }[] =>
  [...markdown.matchAll(/\[((?:[^[\]]|\[[^\]]*\])*)\]\(([^)\s]+)\)/g)].map(
    ([, text = '', to = '']) => ({ text, to }),
  );
