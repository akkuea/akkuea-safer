import { mkdir } from 'node:fs/promises';
import { buildAssets } from '../src/server/assets.ts';
import { readConfig } from '../src/server/config.ts';
import { createService } from '../src/server/service.ts';
import { openPage } from './browser.ts';

/**
 * Pictures for the video, at twice the size: the landing, a loan whose price falls, and a whole rescue on
 * the real testnet, first with one press and then by hand. It prints what the pages say and the
 * transactions, so that whoever cuts the video says the same.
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
  { width: 1280, height: 860, phone: false, scale: 2 },
  { theme: 'dark', language: 'en' },
);
const begin = performance.now();
const say = async (moment: string, selector: string) => {
  const found = await page.evaluate(
    `[...document.querySelectorAll(${JSON.stringify(selector)})].map((e) => (e.innerText + ' ' + (e.href ?? '')).replace(/\\s+/g, ' ')).join(' | ')`,
  );
  console.log(`${moment}: ${found as string}`);
};
/** The window, once what moves has come to rest. */
const still = async (name: string, rest = 900) => {
  await page.evaluate('document.activeElement?.blur()');
  await Bun.sleep(rest);
  await Bun.write(`${OUT}/film-${name}.jpg`, await page.frame());
};
const whole = async (name: string) => {
  await page.evaluate('document.activeElement?.blur()');
  await Bun.sleep(900);
  await Bun.write(`${OUT}/film-${name}.jpg`, await page.picture());
};
/** Frames as fast as Chrome gives them, each with its moment. */
async function burst(name: string, frames: number): Promise<void> {
  const start = performance.now();
  const at: number[] = [];
  for (let index = 0; index < frames; index++) {
    at.push(Math.round(performance.now() - start));
    const number = String(index).padStart(3, '0');
    await Bun.write(`${OUT}/film-${name}-${number}.jpg`, await page.frame());
  }
  console.log(`${name}, in milliseconds: ${at.join(' ')}`);
}
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;

try {
  await page.go('#/');
  await still('landing', 5000);
  // The tower of the invented loan, caught by its net, and then without one.
  const tower = (what: string) =>
    page.evaluate(`document.querySelector('[data-action="tower"][data-value="${what}"]').click()`);
  await tower('net');
  await still('tower-net', 1500);
  await tower('crash');
  await burst('tower-caught', 60);
  await still('tower-paid', 3000);
  await page.go('#/');
  await Bun.sleep(5000);
  await tower('crash');
  await burst('tower-lost', 60);
  await still('tower-gone', 2000);

  await page.go('#/app');
  await still('app');

  await page.go('#/example/one');
  await whole('loan');
  for (let share = 0; share <= 32; share++) {
    await page.evaluate(
      `(() => { const field = document.querySelector('#move'); field.step = '1'; field.value = '${share}'; field.dispatchEvent(new Event('input', { bubbles: true })); })()`,
    );
    await Bun.sleep(300);
    const number = String(share).padStart(3, '0');
    await Bun.write(`${OUT}/film-loan-fall-${number}.jpg`, await page.picture());
  }

  await page.go('#/demo');
  await still('demo-before', 2500);
  await page.click('[data-action="demo"][data-value="xoxno"]');
  // Pressing it scrolled there. Whoever comes from the landing starts at the top.
  await page.evaluate('scrollTo(0, 0)');
  await still('demo-opening', 2500);
  const step = (name: string) => `document.querySelectorAll('.story .done').length >= ${name}`;
  await page.until(step('1'), 150_000);
  await burst('demo-rises', 24);
  await page.until(step('3'), 90_000);
  await still('demo-not-stolen', 100);
  await page.until(step('4'), 90_000);
  await burst('demo-caught', 24);
  await page.until(says('The net saved it'), 90_000);
  await burst('demo-thrown', 40);
  await page.until(step('6'), 90_000);
  await still('demo-saved', 3000);
  await say('demo', '.words h2, .words .lead, .story li, .story a');

  await page.go('#/practice');
  await page.click('[data-value="practice xoxno"]');
  await page.until("document.querySelector('[data-action=sign-net]')", 150_000);
  await whole('net-loan');
  await say('opened', 'h1, .figures > div');
  await page.click('[data-action="sign-net"]');
  await page.until("document.querySelector('[data-action=fall]')", 90_000);
  await whole('net-waiting');
  await say('waiting', 'h1, .figures > div');
  await page.click('[data-action="misuse"]');
  await page.until("document.querySelectorAll('.answers code').length === 3", 60_000);
  await whole('net-steal');
  await say('thief', '.answers li');
  await page.click('[data-action="fall"]');
  await page.until(says('It repaid the loan'), 90_000);
  await whole('net-sent');
  await say('repaid', 'h1, .figures > div, a[href*="/testnet/tx/"]');
  await page.click('[data-action="settle"]');
  await page.until(says('You gave the test money back'), 90_000);
  console.log(`${Math.round((performance.now() - begin) / 1000)} s`);
} catch (error) {
  await whole('stopped');
  console.error(error, await page.evaluate('document.body.innerText'));
  process.exitCode = 1;
}
page.close();
await server.stop(true);
