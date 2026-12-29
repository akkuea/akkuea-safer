import { render } from './diagrams.ts';

for (const [name, svg] of render()) {
  await Bun.write(new URL(`../${name}`, import.meta.url), svg);
}
