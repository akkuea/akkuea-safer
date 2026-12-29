import { expect, test } from 'bun:test';
import { render } from './diagrams.ts';

test('the pictures in the documentation are the ones that the code draws', async () => {
  for (const [name, svg] of render()) {
    expect(await Bun.file(new URL(`../${name}`, import.meta.url)).text()).toBe(svg);
  }
});
