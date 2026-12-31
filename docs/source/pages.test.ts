import { describe, expect, test } from 'bun:test';
import { posix } from 'node:path';
import scripts from '../../package.json' with { type: 'json' };
import { renderLlms } from './llms.ts';
import { anchorsOf, linksOf, parsePage, readGroups, REPO, root, withoutCode } from './pages.ts';

const groups = await readGroups();
const pages = groups.flatMap((group) => group.pages);
const read = (path: string) => Bun.file(`${root}/${path}`).text();
const everyFile = async (pattern: string) =>
  (await Array.fromAsync(new Bun.Glob(pattern).scan({ cwd: root }))).filter(
    (path) => !path.includes('node_modules'),
  );

test('the menu has every page, once', async () => {
  const files = await everyFile('docs/*.md');
  expect(pages.map(({ name }) => `docs/${name}.md`).toSorted()).toEqual(files.toSorted());
});

test.each(pages.map((page) => [page.name, page] as const))(
  '%s says what it is, and Mintlify can read it',
  (_, { title, description, body }) => {
    expect(title).not.toBe('');
    // Mintlify cuts the description in its index after this.
    expect(description.length).toBeWithin(60, 301);
    // The title is the first heading already.
    expect(withoutCode(body)).not.toMatch(/^# /m);
    // It would take these for code.
    expect(withoutCode(body)).not.toMatch(/[<{}]/);
  },
);

test('no two pages describe themselves alike', () => {
  expect(new Set(pages.map(({ title }) => title)).size).toBe(pages.length);
  expect(new Set(pages.map(({ description }) => description)).size).toBe(pages.length);
});

describe('every link leads somewhere', () => {
  const guides = [
    ...pages.map(({ name }) => `docs/${name}.md`),
    'README.md',
    'CONTRIBUTING.md',
    'llms.txt',
    'AGENTS.md',
  ];
  test.each(guides)('%s', async (guide) => {
    const text = await read(guide);
    const missing: string[] = [];
    for (const { text: says, to } of linksOf(text)) {
      const [target = '', anchor] = to
        .replace(new RegExp(`^${REPO}/(?:blob|tree)/main/`), '/')
        .replace(`${REPO.replace('github.com', 'raw.githubusercontent.com')}/main/`, '/')
        .split('#');
      if (target.includes(':')) continue;
      const path =
        target === ''
          ? guide
          : target.startsWith('/')
            ? target.slice(1)
            : posix.join(posix.dirname(guide), target);
      const file = Bun.file(`${root}/${path}`);
      const isFolder = (await everyFile(`${path.replace(/\/$/, '')}/*`)).length > 0;
      if (!(await file.exists())) {
        if (!isFolder) missing.push(to);
        continue;
      }
      if (anchor !== undefined && !anchorsOf(await file.text()).has(anchor)) missing.push(to);
      // Between pages, only these work both on GitHub and on Mintlify.
      if (guide.startsWith('docs/') && !/^(?:https:|\.\/|#)/.test(to)) missing.push(to);
      // A link to a test is called like the test.
      const name = /^`(.+ .+)`$/.exec(says)?.[1];
      if (path.endsWith('.test.ts') && name !== undefined) {
        if (!(await file.text()).includes(name)) missing.push(says);
      }
    }
    expect(missing).toEqual([]);
  });
});

test('what the pages quote from the judge is what it prints', async () => {
  const judge = await read('packages/verify/src/judge.ts');
  const quoted = pages
    .filter(({ name }) => name === 'claims' || name === 'security')
    .flatMap(({ body }) => [
      ...withoutCode(body)
        .replaceAll(/\s+/g, ' ')
        .matchAll(/"([^"]+)"/g),
    ])
    .map(([, words = '']) => words);
  expect(quoted.length).toBeGreaterThan(10);
  expect(quoted.filter((words) => !judge.includes(words))).toEqual([]);
});

test('the pages name only commands that exist', () => {
  const named = pages.flatMap(({ body }) =>
    [...body.matchAll(/bun run (?:--silent )?([a-z:]+)/g)].map(([, name = '']) => name),
  );
  expect([...new Set(named)].filter((name) => !(name in scripts.scripts))).toEqual([]);
});

test('llms.txt is what the pages say. If not: bun run llms', async () => {
  expect(await read('llms.txt')).toBe(await renderLlms());
});

test('a page that lacks its beginning is noticed', () => {
  expect(parsePage('# A page')).toEqual({ title: '', description: '', body: '' });
  expect(parsePage('---\ntitle: 7\n---\ntext').title).toBe('');
});

test('names headings as GitHub does', () => {
  const page =
    '## 1. No `code`, please\n## Twice\n## Twice\n## Version 2.1\n```bash\n# not one\n```\n';
  expect([...anchorsOf(page)]).toEqual(['1-no-code-please', 'twice', 'twice-1']);
});
