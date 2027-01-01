import { buildAssets } from '../src/server/assets.ts';
import { readConfig } from '../src/server/config.ts';
import { en } from '../src/client/messages.en.ts';
import { es } from '../src/client/messages.es.ts';
import { createService } from '../src/server/service.ts';
import { openPage } from './browser.ts';

/**
 * Does in a real browser, on the real testnet: a loan that adds some of what it owes as collateral, signs a net
 * that pays with that, and falls. Then it gives the money back. On XOXNO on a desktop and in English, and on Blend on
 * a phone and in Spanish.
 *
 *   bun run screens:own [xoxno|blend] [https://a-site-that-runs-safer/]
 */
const protocol = process.argv[2] === 'blend' ? 'blend' : 'xoxno';
const isPhone = protocol === 'blend';
const { net: t } = isPhone ? es : en;
const [, , , site] = process.argv;
// Without an address, it tries the code that is here.
const server =
  site === undefined
    ? Bun.serve({
        port: 0,
        idleTimeout: 120,
        fetch: createService(readConfig(process.env), await buildAssets()),
      })
    : null;
const page = await openPage(
  site ?? server?.url.href ?? '',
  isPhone ? { width: 390, height: 844, phone: true } : { width: 1280, height: 860, phone: false },
  isPhone ? { theme: 'dark', language: 'es' } : { theme: 'light', language: 'en' },
);
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const figure = () => page.evaluate("document.querySelector('.figures dd')?.innerText");

let isOpen = false;
try {
  await page.go(`#/practice/${protocol}/1.25`);
  await page.click(`[data-value="practice ${protocol}"]`);
  await page.until("document.querySelector('[data-action=sign-net]')", 150_000);
  isOpen = true;
  await page.click('[data-action="net-from"][data-value="loan"]');
  await page.until("document.querySelector('[data-action=add-reserve]')");
  await Bun.write(`screens/own-${protocol}-before.jpg`, await page.picture());
  await page.click('[data-action="add-reserve"]');
  await page.until("document.querySelector('[data-action=sign-net]:not([disabled])')", 90_000);
  console.log(`PASS  A loan on ${protocol} holds some of what it owes as collateral`);
  await Bun.write(`screens/own-${protocol}-ready.jpg`, await page.picture());

  await page.click('[data-action="sign-net"]');
  await page.until(says(t.offsetPromise[1] ?? ''), 90_000);
  console.log('PASS  Its owner signed a net that pays with that');
  await Bun.write(`screens/own-${protocol}-waiting.jpg`, await page.picture());
  await page.until("document.querySelector('[data-action=fall]:not([disabled])')", 60_000);
  await page.click('[data-action="fall"]');
  await page.until(`${says(t.sent)} && document.querySelector('[data-action=settle]')`, 120_000);
  console.log(`PASS  It fell, and paid by itself. Health now: ${String(await figure())}`);
  await Bun.write(`screens/own-${protocol}-paid.jpg`, await page.picture());
} catch (error) {
  console.error(error, await page.evaluate('document.body.innerText'));
  await Bun.write(`screens/own-${protocol}-failed.jpg`, await page.picture());
  process.exitCode = 1;
}
if (isOpen) {
  await page.click('[data-action="settle"]').catch(() => undefined);
  await page.until(says(t.settled), 90_000).catch(() => undefined);
}
page.close();
await server?.stop(true);
