#!/usr/bin/env bun
/**
 * What a safety net would have done for loans that were never real, with prices that were: XLM as people
 * traded it on Stellar for a year. It needs no network.
 *
 *   bun run backtest
 */
import type { Prices } from './prices.ts';

export interface Net {
  /** It repays when health falls below this. */
  readonly limit: number;
  /** How much of the debt it repays, from 0 to 1. */
  readonly share: number;
}

export interface Fate {
  /** Whether health went below 1, which is where anybody may liquidate. */
  readonly without: boolean;
  /** The same loan with a safety net. */
  readonly withNet: boolean;
  /** Whether the net repaid, in time or not. */
  readonly paid: boolean;
  /** The same loan, if the same money had repaid it on the first day. */
  readonly paidFirst: boolean;
}

/** How often somebody looks at the loan, counted in prices, and which one they look at first. */
export interface Watch {
  readonly every: number;
  readonly first: number;
}

const ALWAYS: Watch = { every: 1, first: 0 };

/**
 * Follows one loan that holds XLM and owes dollars. Its health moves as the price does, whatever the
 * protocol and its rules, because everything else in it stands still. Interest is left out.
 *
 * The net is late on purpose: whoever watches sees a price and pays at the next one, 15 minutes after.
 */
export function follow(
  prices: readonly number[],
  start: number,
  { limit, share }: Net,
  { every, first: offset }: Watch = ALWAYS,
): Fate {
  const [first = 0] = prices;
  let lowest = Infinity;
  let paid = false;
  let isDue = false;
  let withNet = false;
  let index = 0;
  for (const price of prices) {
    const health = (start * price) / first;
    lowest = Math.min(lowest, health);
    // Whoever liquidates gets there first when both could.
    if (!paid && health < 1) withNet = true;
    if (isDue) paid = true;
    if (paid && health / (1 - share) < 1) withNet = true;
    isDue ||= health < limit && index % every === offset;
    index++;
  }
  return { without: lowest < 1, withNet, paid, paidFirst: lowest / (1 - share) < 1 };
}

/**
 * From how many days a price fell by at least each share, in hundredths, at some moment of the `days` that
 * followed. The first number is for a fall of nothing, so it is how many days there are.
 */
export function fellWithin(
  prices: readonly number[],
  days: number,
  { perDay = 96, most = 50 }: { readonly perDay?: number; readonly most?: number } = {},
): readonly number[] {
  const falls: number[] = [];
  for (let start = 0; start + days * perDay < prices.length; start += perDay) {
    const window = prices.slice(start, start + days * perDay + 1);
    falls.push(
      1 - window.reduce((lowest, price) => Math.min(lowest, price), Infinity) / (window[0] ?? 1),
    );
  }
  return Array.from(
    { length: most + 1 },
    (_, share) => falls.filter((fall) => fall * 100 >= share).length,
  );
}

export interface Tally {
  readonly loans: number;
  readonly without: number;
  readonly withNet: number;
  readonly paid: number;
  readonly paidFirst: number;
}

/** As long as a safety net lasts. */
const DAYS = 28;

/** Opens one loan a day, each with the same health, and follows each for as long as a safety net lasts. */
export function backtest(
  { step, prices }: Prices,
  start: number,
  net: Net,
  watch: Watch = ALWAYS,
): Tally {
  const day = 86_400 / step;
  const tally = { loans: 0, without: 0, withNet: 0, paid: 0, paidFirst: 0 };
  for (let at = 0; at + DAYS * day <= prices.length; at += day) {
    const fate = follow(prices.slice(at, at + DAYS * day), start, net, watch);
    tally.loans++;
    for (const what of ['without', 'withNet', 'paid', 'paidFirst'] as const) {
      if (fate[what]) tally[what]++;
    }
  }
  return tally;
}

/**
 * How many loans are lost when somebody looks only every so many hours. It depends on the hour at which they
 * begin, so these are the fewest and the most.
 */
export function rarely(year: Prices, start: number, net: Net, hours: number): [number, number] {
  const hour = 3_600 / year.step;
  const lost = Array.from(
    { length: hours },
    (_, first) => backtest(year, start, net, { every: hours * hour, first: first * hour }).withNet,
  );
  return [Math.min(...lost), Math.max(...lost)];
}

/** The loans and the nets that the documentation talks about. */
const cases = [1.1, 1.2, 1.3, 1.5].flatMap((start) =>
  [1.05, 1.1]
    .filter((limit) => limit < start)
    .map((limit) => ({ start, net: { limit, share: 0.25 } })),
);

export function report(year: Prices): string[] {
  const date = (at: number) => new Date(at * 1000).toISOString().slice(0, 10);
  const until = date(year.from + year.prices.length * year.step);
  const dollars = (price: number) => `$${(price / 1e6).toFixed(4)}`;
  const highest = year.prices.reduce((a, b) => Math.max(a, b));
  const lowest = year.prices.reduce((a, b) => Math.min(a, b));
  return [
    `XLM on Stellar, ${date(year.from)} to ${until}, from ${dollars(lowest)} to ${dollars(highest)}.`,
    `One invented loan a day, each followed for ${DAYS} days.`,
    '',
    ...cases.map(({ start, net }) => {
      const { loans, without, withNet, paid, paidFirst } = backtest(year, start, net);
      return [
        `Health ${start.toFixed(2)}, net of ${net.share * 100}% below ${net.limit.toFixed(2)}:`,
        `of ${loans} loans, ${without} could be liquidated, and ${withNet} with the net.`,
        `It paid in ${paid}. The same money on the first day leaves ${paidFirst}.`,
      ].join(' ');
    }),
    '',
    'With the net, and somebody who looks only every so often:',
    ...cases.map(({ start, net }) => {
      const lost = [6, 12, 24].map((hours) => {
        const [fewest, most] = rarely(year, start, net, hours);
        return `${fewest === most ? most : `${fewest} to ${most}`} every ${hours} hours`;
      });
      return `Health ${start.toFixed(2)}, below ${net.limit.toFixed(2)}: ${lost.join(', ')}.`;
    }),
  ];
}

if (import.meta.main) {
  const { default: year } = await import('../data/xlm.json');
  console.log(report(year).join('\n'));
}
