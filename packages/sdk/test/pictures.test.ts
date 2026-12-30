import { expect, test } from 'bun:test';
import { picturesAt } from '../pictures.ts';

const guide = await Bun.file(new URL('../README.md', import.meta.url)).text();

test('every picture of the guide exists, in both themes', async () => {
  const pictures = [...guide.matchAll(/(?:src|srcset)="([^"]+)"/g)].map(([, path = '']) => path);
  expect(pictures.length).toBeGreaterThan(0);
  expect(pictures.length % 2).toBe(0);
  for (const path of pictures) {
    expect(await Bun.file(new URL(`../${path}`, import.meta.url)).exists()).toBe(true);
  }
});

test('on npm, a picture is the one of that version', () => {
  const there = picturesAt(guide, '1.2.3');
  expect(there).not.toContain('"../');
  expect(there).toContain(
    'src="https://raw.githubusercontent.com/akkuea/akkuea-safer/v1.2.3/docs/diagrams/sdk-read-light.svg"',
  );
});
