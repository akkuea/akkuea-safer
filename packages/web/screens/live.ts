import { mkdir } from 'node:fs/promises';
import { buildAssets } from '../src/server/assets.ts';
import { readConfig } from '../src/server/config.ts';
import { createService } from '../src/server/service.ts';
import { openPage } from './browser.ts';

/**
 * Does in a real browser, on the real testnet, what the page of a practice loan promises: opens a loan in
 * each protocol, signs a safety net above its health, and sees it repay. It prints every transaction.
 */

const OUT = 'screens';
await mkdir(OUT, { recursive: true });
const server = Bun.serve({
  port: 0,
  idleTimeout: 120,
  fetch: createService(readConfig(process.env), await buildAssets()),
});

const page = await openPage(
  server.url.href,
  { width: 1280, height: 860, phone: false },
  { theme: 'dark', language: 'en' },
);
const links = () =>
  page.evaluate(
    `[...document.querySelectorAll('a[href*="/testnet/tx/"]')].map((a) => a.href).join('\\n')`,
  );
const picture = async (name: string) => {
  await Bun.write(`${OUT}/live-${name}.jpg`, await page.picture());
};
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;

try {
  for (const protocol of ['xoxno', 'blend']) {
    const begin = performance.now();
    await page.go('#/practice');
    await page.click(`[data-value="practice ${protocol}"]`);
    await page.until(`document.querySelectorAll('.steps .done').length > 1`, 90_000);
    await picture(`${protocol}-practice`);
    await page.until(
      `document.querySelector('[data-action="sign-net"]') || document.querySelector('.notice.warning')`,
      120_000,
    );
    await page.click('[data-action="check"]');
    await page.until("document.querySelector('.verdict')", 60_000);
    console.log(await page.evaluate("document.querySelector('.verdict').textContent"));
    await picture(`${protocol}-loan`);
    await page.click('[data-action="net-limit"][data-value="1250000000000000000"]');
    await page.click('[data-action="sign-net"]');
    await page.until(says('It repaid the loan'), 90_000);
    await picture(`${protocol}-net`);
    console.log(`${protocol}: ${Math.round((performance.now() - begin) / 1000)} s`, await links());
  }
} catch (error) {
  await picture('stopped');
  console.error(error, await page.evaluate('document.body.innerText'));
  process.exitCode = 1;
}
page.close();
await server.stop(true);
