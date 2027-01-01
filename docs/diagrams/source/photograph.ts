/**
 * Copies some diagrams as PNG, 1920 pixels wide, for sites that do not show an SVG. It needs Chrome, and the
 * font Inter, because a picture keeps whatever letters this computer has.
 *
 *   bun run diagrams:png
 */
import { $ } from 'bun';

const COPIES = {
  idea: 'idea',
  net: 'net-diagram',
  rescue: 'rescue-diagram',
  packages: 'packages',
  proof: 'proof',
} as const;

const font = await $`fc-match Inter family`.text();
if (!font.startsWith('Inter')) throw new Error('install the font Inter first');

const view = new Bun.WebView({ width: 960, height: 600, backend: { type: 'chrome' } });
await view.navigate('data:text/html,<title>Diagram</title>');
await view.cdp('Emulation.setDefaultBackgroundColorOverride', {
  color: { r: 0, g: 0, b: 0, a: 0 },
});
for (const [from, to] of Object.entries(COPIES)) {
  const svg = await Bun.file(new URL(`../${from}-light.svg`, import.meta.url)).text();
  const [, width = 0, height = 0] = (/viewBox="0 0 (\d+) (\d+)"/.exec(svg) ?? []).map(Number);
  if (width === 0) throw new Error(`${from} does not say its size`);
  await view.cdp('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1920 / width,
    mobile: false,
  });
  const page = `<body style="margin:0"><style>svg{display:block}</style>${svg}</body>`;
  await view.evaluate(`document.documentElement.innerHTML = ${JSON.stringify(page)}`);
  await view.evaluate('document.fonts.ready.then(() => true)');
  await Bun.sleep(200);
  const { data } = await view.cdp<{ data: string }>('Page.captureScreenshot', { format: 'png' });
  await Bun.write(new URL(`../../images/${to}.png`, import.meta.url), Uint8Array.fromBase64(data));
  console.log(`docs/images/${to}.png`);
}
view.close();
