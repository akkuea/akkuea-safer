import { mkdir } from 'node:fs/promises';
import { buildAssets } from '../src/server/assets.ts';
import { readConfig } from '../src/server/config.ts';
import { createService } from '../src/server/service.ts';
import { openPage } from './browser.ts';

/**
 * Does in a real browser, on the real testnet, what the page of a practice loan promises: opens a loan in
 * each protocol, cancels one safety net, makes health fall and sees another repay, and gives the money
 * back. It prints the transactions.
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
  // The bar of a safety net takes a moment to reach its place.
  await Bun.sleep(700);
  await Bun.write(`${OUT}/live-${name}.jpg`, await page.picture());
};
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;

try {
  // A whole rescue with one press, and then the same by hand.
  for (const protocol of ['xoxno', 'blend']) {
    await page.go('#/demo');
    await page.click(`[data-action="demo"][data-value="${protocol}"]`);
    await page.until("document.querySelectorAll('.story .done').length === 6", 240_000);
    await Bun.sleep(3000);
    await picture(`${protocol}-demo`);
    console.log(await page.evaluate("document.querySelector('.below').innerText"), await links());
  }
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
    // A net that waits, and that its owner takes back.
    await page.click('[data-action="net-limit"][data-value="1050000000000000000"]');
    await page.click('[data-action="sign-net"]');
    await page.until(says('Waiting, and watching'), 60_000);
    await page.click('[data-action="cancel"]');
    await page.until(says('Its owner used up the number'), 60_000);
    await picture(`${protocol}-cancelled`);
    await page.evaluate('history.back()');
    await page.until(`document.querySelector('[data-action="sign-net"]')`, 60_000);

    // One that works when health falls.
    await page.click('[data-action="net-limit"][data-value="1200000000000000000"]');
    await page.click('[data-action="sign-net"]');
    await page.until("document.querySelector('[data-action=fall]')", 90_000);
    await page.click('[data-action="misuse"]');
    await page.until("document.querySelectorAll('.answers code').length === 3", 60_000);
    await picture(`${protocol}-waiting`);
    await page.click('[data-action="fall"]');
    await page.until(says('It repaid the loan'), 90_000);
    await picture(`${protocol}-net`);

    // So that the test markets can lend to whoever comes next.
    await page.click('[data-action="settle"]');
    await page.until(says('You gave the test money back'), 90_000);
    console.log(`${protocol}: ${Math.round((performance.now() - begin) / 1000)} s`, await links());
  }

  // A real loan on mainnet, whose contract is asked and nothing more.
  await page.go('#/at/1/xoxno-1');
  await page.until("!document.querySelector('.skeleton')", 60_000);
  for (let account = 2; account < 40; account++) {
    if (
      await page.evaluate(
        "Boolean(document.querySelector('[data-action=rehearse]:not([disabled])'))",
      )
    )
      break;
    await page.go(`#/at/${account}/xoxno-${account}`);
    await page.until("!document.querySelector('.skeleton')", 60_000);
  }
  await page.click('[data-action="rehearse"]');
  await page.until(says('nothing was signed or sent'), 60_000);
  await page.click('[data-action="check"]');
  await page.until("document.querySelector('.verdict')", 60_000);
  await picture('mainnet');
  console.log('mainnet', await page.evaluate("document.querySelector('.verdict').textContent"));
} catch (error) {
  await picture('stopped');
  console.error(error, await page.evaluate('document.body.innerText'));
  process.exitCode = 1;
}
page.close();
await server.stop(true);
