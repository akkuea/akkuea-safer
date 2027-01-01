import { mkdir } from 'node:fs/promises';
import { createApp } from '../src/server/app.ts';
import { buildAssets } from '../src/server/assets.ts';
import { createChecker } from '../src/server/check.ts';
import { createReader, type Reader } from '@akkuea/safer';
import { NOBODY, recordedNetwork } from '../test/network.ts';
import { nets, practiceNetwork } from '../test/practice.ts';
import { hardCases, only } from '../test/sandbox.ts';
import { openPage, type Page, type Size } from './browser.ts';

/**
 * Opens every page in a real browser, on a phone and on a desktop, in light and dark. It looks for
 * what only a browser can show, and saves a picture of each page for somebody to look at.
 *
 * The loans are recorded or invented, so it needs no network and shows nobody's position.
 */

const OUT = 'screens';
const PHONE: Size = { width: 390, height: 844, phone: true };
const DESKTOP: Size = { width: 1280, height: 860, phone: false };
const SMALLEST: Size = { width: 320, height: 640, phone: true };
/** A laptop of 13 inches, once the browser has taken its part. */
const LAPTOP: Size = { width: 1280, height: 680, phone: false };
const KINDS = new Map([
  [PHONE, 'phone'],
  [DESKTOP, 'desktop'],
  [SMALLEST, 'smallest'],
  [LAPTOP, 'laptop'],
]);

const recorded = createReader(recordedNetwork(), 'mainnet');
let isDown = false;
const read: Reader = (query) => {
  if (isDown) return Promise.reject(new Error('down'));
  if (query.kind === 'address') return recorded(query);
  if (query.account === '21') return Promise.reject(new Error('down'));
  if (query.account === '22') return new Promise(() => undefined);
  const cases = Object.values(hardCases(Math.floor(Date.now() / 1000)));
  const loan = cases[Number(query.account) - 1];
  return Promise.resolve(loan ? only(loan) : { network: 'mainnet', loans: [], leftOut: 0 });
};
const server = Bun.serve({
  port: 0,
  idleTimeout: 60,
  fetch: createApp({
    read,
    check: createChecker({ mainnet: recordedNetwork(), testnet: recordedNetwork() }),
    testnet: practiceNetwork(),
    assets: await buildAssets(),
  }),
});

const blend = 'blend-CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO';
const screens: readonly (readonly [name: string, hash: string])[] = [
  ['landing', '#/'],
  ['method', '#/method'],
  ['app', '#/app'],
  ['demo', '#/demo'],
  ['example-tower', '#/example/tower'],
  ['example-overview', '#/example'],
  ['example-loan', '#/example/one'],
  ['example-scenario', '#/example/scenario'],
  ['recorded-tower', `#/at/${NOBODY}/tower`],
  ['open-tower', '#/at/1/tower'],
  ['old-price-tower', '#/at/2/tower'],
  ['dollars-tower', '#/at/7/tower'],
  ['no-debt-tower', '#/at/3/tower'],
  ['reading-tower', '#/at/22/tower'],
  ['recorded-overview', `#/at/${NOBODY}`],
  ['recorded-xoxno', `#/at/${NOBODY}/xoxno-0`],
  ['recorded-blend', `#/at/${NOBODY}/${blend}`],
  ['open', '#/at/1/xoxno-1'],
  ['old-price', '#/at/2/xoxno-2'],
  ['no-debt', '#/at/3/xoxno-3'],
  ['disagreement', '#/at/4/xoxno-4'],
  ['no-price', '#/at/5/xoxno-5'],
  ['frozen', '#/at/6/blend-frozen'],
  ['dollars', '#/at/7/xoxno-7'],
  ['dollars-overview', '#/at/7'],
  ['long-name', '#/at/8/xoxno-8'],
  ['long-name-overview', '#/at/8'],
  ['paused', '#/at/9/blend-paused'],
  ['practice', '#/practice'],
  ['practice-copy', '#/practice/blend/1.07'],
  ['testnet-loan', '#/testnet/at/127/xoxno-127'],
  ...Object.keys(nets).map((net) => [`net-${net}`, `#/net/${net}`] as const),
  ['nothing', '#/at/20'],
  ['unreachable', '#/at/21'],
  ['reading', '#/at/22'],
];

const problems: string[] = [];
const report = (where: string, found: readonly string[]) => {
  for (const problem of found) problems.push(`${where}: ${problem}`);
};

await mkdir(OUT, { recursive: true });

async function visitAll(size: Size, theme: 'light' | 'dark', language: 'en' | 'es') {
  const kind = KINDS.get(size) ?? 'other';
  const page = await openPage(server.url.href, size, { theme, language });
  for (const [name, hash] of screens) {
    const where = `${name}-${kind}-${theme}-${language}`;
    await page.go(hash);
    await page.until(
      name === 'reading'
        ? "document.querySelector('.skeleton')"
        : "!document.querySelector('.skeleton')",
    );
    report(where, await page.faults());
    if (size === PHONE || size === DESKTOP)
      await Bun.write(`${OUT}/${where}.jpg`, await page.picture());
  }
  page.close();
}

await Promise.all([
  visitAll(PHONE, 'dark', 'es'),
  visitAll(PHONE, 'light', 'en'),
  visitAll(DESKTOP, 'dark', 'en'),
  visitAll(DESKTOP, 'light', 'es'),
  visitAll(SMALLEST, 'dark', 'es'),
  visitAll(LAPTOP, 'light', 'en'),
]);

/** What a person does, from the search to the plan. */
async function walk(page: Page) {
  const check = async (what: string, condition: string) => {
    const holds = await page.until(condition, 5000).then(
      () => true,
      () => false,
    );
    if (!holds) problems.push(`walk: ${what}`);
  };
  const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;

  await page.go('#/');
  await page.click('.words [data-action="demo"]');
  await check('one press on the landing opens the app', "document.querySelector('.story .now')");
  await check('a loan is rescued', says('The net saved it'));
  await check('and the money goes back', "document.querySelectorAll('.story .done').length === 6");
  // The net throws the word up, and it needs a moment to land.
  await Bun.sleep(4000);
  report('walk', await page.faults());
  await Bun.write(`${OUT}/walk-demo.jpg`, await page.picture());
  await page.click('.story ~ .buttons a[href^="#/net/"]');
  await check('its net has a page', "document.querySelector('.scale')");
  await page.go('#/app');
  await check('the app remembers it', says('Your safety nets'));
  await Bun.write(`${OUT}/walk-app.jpg`, await page.picture());
  await page.click('#query');
  await page.type('hello');
  await page.press('Enter');
  await check('a mistake is explained', says('Enter an address'));
  await page.evaluate("document.querySelector('#query').select()");
  await page.type(NOBODY);
  await page.press('Enter');
  await check(
    'a search raises a tower',
    says('See the whole loan') + " && document.querySelector('safer-tower canvas')",
  );
  await check('the title has the focus', "document.activeElement.tagName === 'H1'");

  await page.go('#/');
  const press = (what: string) => page.click(`[data-action="tower"][data-value="${what}"]`);
  await press('net');
  await check('a net goes up', says('Net is up'));
  await press('crash');
  await check('the net catches the word and pays', says('The net paid 303.45 USDC'));
  await check('it is used up', "!document.querySelector('.acts .switch[aria-checked=true]')");
  await page.until("document.querySelector('.handle').textContent.includes('33.3%')");
  await Bun.sleep(1500);
  await press('crash');
  await check('without a net the sea covers everything', says('Liquidated at $0.0569'));
  // The water needs a moment to cover the words.
  await Bun.sleep(1200);
  report('walk', await page.faults());
  await Bun.write(`${OUT}/walk-tower-lost.jpg`, await page.picture());
  await press('again');
  await check('the tower can be raised again', "!document.querySelector('.stage.high')");
  await page.press('PageDown');
  await check(
    'a key moves the price',
    "document.querySelector('.handle').getAttribute('aria-valuenow') === '28.3'",
  );

  await page.go('#/example/one');
  await page.focus('#move');
  for (let step = 0; step < 4; step++) await page.press('ArrowRight');
  await check(
    'a slider keeps the focus while the page changes',
    "document.activeElement.id === 'move'",
  );
  await check(
    'a price can fall',
    says('If XLM falls') + " && document.querySelector('#move').value === '20'",
  );
  await check('layers are lost', "document.querySelector('safer-drawing .lost')");
  await Bun.write(`${OUT}/walk-fall.jpg`, await page.picture());

  await page.focus('#amount');
  await page.evaluate("document.querySelector('#amount').select()");
  await page.type('100');
  await check('typing is not interrupted', "document.querySelector('#amount').value === '100'");
  await check('the plan follows', says('1.10'));

  for (const [name, loan] of [
    ['xoxno', 'xoxno-0'],
    ['blend', blend],
  ] as const) {
    await page.go(`#/at/${NOBODY}/${loan}`);
    await page.until("document.querySelector('[data-action=check]')");
    await page.click('[data-action="check"]');
    await check(`${name} agrees`, "document.querySelector('.verdict')");
    report('walk', await page.faults());
    await Bun.write(`${OUT}/walk-check-${name}.jpg`, await page.picture());
  }

  await page.go('#/practice');
  await page.click('[data-value="practice xoxno"]');
  await check('a practice loan opens', says('XOXNO #127'));
  await check('its owner can pay', "document.querySelector('[data-action=pay]')");
  await Bun.write(`${OUT}/walk-practice-loan.jpg`, await page.picture());
  await page.click('[data-action="pay"]');
  await check('a payment shows its transaction', says('See the transaction'));
  await page.click('[data-action="sign-net"]');
  await check('a safety net waits', says('Waiting, and watching'));
  await page.click('[data-action="misuse"]');
  await check('stealing with it is refused', says('The signature is not for this'));
  await Bun.write(`${OUT}/walk-net-waiting.jpg`, await page.picture());
  await page.click('[data-action="fall"]');
  await check('a safety net repays the loan once health falls', says('It repaid the loan'));
  await check('the fall is there to see', says('See the fall'));
  await Bun.write(`${OUT}/walk-net-sent.jpg`, await page.picture());
  await page.click('[data-action="settle"]');
  await check('the test money can be given back', says('You gave the test money back'));
  await page.evaluate('history.back()');
  await check('the loan remembers its safety net', says('Already used'));

  await page.click('[data-action="net-steps"][data-value="two"]');
  await check('a net can pay in two steps', says('If it still falls below 1.10'));
  await Bun.write(`${OUT}/walk-two-steps.jpg`, await page.picture());
  await page.click('[data-action="sign-net"]');
  await check('both steps are on one page', says('Second step'));
  await page.click('[data-action="fall"]');
  await check('the first step pays alone', says('It repaid the loan'));
  await Bun.write(`${OUT}/walk-first-step.jpg`, await page.picture());
  await page.click('[data-action="fall"]');
  await check('the second step pays when it falls again', says('Second step: It repaid'));
  await Bun.write(`${OUT}/walk-second-step.jpg`, await page.picture());
  await page.evaluate('history.back()');
  await check('the loan remembers both steps', says('Below 1.10, repay'));
  report('walk', await page.faults());
  await page.click('[data-action="connect"], [data-action="net-days"][data-value="14"]');
  await page.go('#/practice');
  await page.click('[data-value="varial blend"]');
  await check('a wallet that is not there is explained', says('Varial did not answer'));
  report('walk', await page.faults());

  await page.go('#/at/2/xoxno-2');
  await page.until("!document.querySelector('.skeleton')");
  isDown = true;
  // The server repeats an answer for some seconds.
  await Bun.sleep(5500);
  await page.click('.top [data-action="read-again"]');
  await check('old numbers stay, and say so', says('We could not reach Stellar'));
  await Bun.write(`${OUT}/walk-offline.jpg`, await page.picture());
  isDown = false;

  await page.go('#/');
  await page.click('[data-action="language"]');
  await check(
    'the language changes',
    says('¿Cuánto puede') + " && document.documentElement.lang === 'es'",
  );
  await page.click('[data-action="theme"]');
  await check('the theme changes', "document.documentElement.dataset.theme === 'light'");
  report('walk', await page.faults());
  page.close();
}
await walk(await openPage(server.url.href, LAPTOP, { theme: 'dark', language: 'en' }));

await server.stop(true);
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`${screens.length} pages look right to the browser. Look at them in ${OUT}/.`);
}
