import { buildAssets } from '../src/server/assets.ts';
import { readConfig } from '../src/server/config.ts';
import { createService } from '../src/server/service.ts';
import { openPage } from './browser.ts';

/**
 * Does in a real browser, on the real testnet: a loan with the health of another one, a safety net that starts
 * from a goal and pays in two steps, and a loan that falls twice. Then it gives the money back.
 *
 *   bun run screens:steps [xoxno|blend] [https://a-site-that-runs-safer/]
 */
const protocol = process.argv[2] === 'blend' ? 'blend' : 'xoxno';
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
  { width: 1280, height: 860, phone: false },
  { theme: 'dark', language: 'en' },
);
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const figure = () => page.evaluate("document.querySelector('.figures dd')?.innerText");

let isOpen = false;
try {
  await page.go(`#/practice/${protocol}/1.25`);
  await page.click(`[data-value="practice ${protocol}"]`);
  await page.until("document.querySelector('[data-action=sign-net]')", 150_000);
  isOpen = true;
  await page.until(says('1.25'));
  console.log(`PASS  A copy of a loan with a health of 1.25, on ${protocol}`);

  await page.click('[data-action="net-goal"][data-value="1500000000000000000"]');
  await page.click('[data-action="net-steps"][data-value="two"]');
  await page.click('[data-action="sign-net"]');
  await page.until(says('Second step'), 90_000);
  console.log('PASS  Both steps are signed, and one page watches them');
  for (const [done, words] of [
    ['The first step pays alone', 'Second step: Waiting, and watching'],
    ['The second step pays when it falls again', 'Second step: It repaid the loan'],
  ] as const) {
    await page.until("document.querySelector('[data-action=fall]:not([disabled])')", 60_000);
    await page.click('[data-action="fall"]');
    await page.until(`${says('See the transaction')} && ${says(words)}`, 120_000);
    console.log(`PASS  ${done}. Health now: ${String(await figure())}`);
  }
} catch (error) {
  console.error(error, await page.evaluate('document.body.innerText'));
  process.exitCode = 1;
}
if (isOpen) {
  await page.click('[data-action="settle"]').catch(() => undefined);
  await page.until(says('You gave the test money back'), 90_000).catch(() => undefined);
}
page.close();
await server?.stop(true);
