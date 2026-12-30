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

/**
 * Follows one loan that holds XLM and owes dollars. Its health moves as the price does, whatever the
 * protocol and its rules, because everything else in it stands still. Interest is left out.
 *
 * The net is late on purpose: it sees a price and pays at the next one, 15 minutes after.
 */
export function follow(prices: readonly number[], start: number, { limit, share }: Net): Fate {
  const [first = 0] = prices;
  const healthAt = (price: number) => (start * price) / first;
  let paid = false;
  let isDue = false;
  let withNet = false;
  for (const price of prices) {
    const health = healthAt(price);
    // Whoever liquidates gets there first when both could.
    if (!paid && health < 1) withNet = true;
    if (isDue) paid = true;
    if (paid && health / (1 - share) < 1) withNet = true;
    isDue ||= health < limit;
  }
  const lowest = healthAt(prices.reduce((least, price) => Math.min(least, price), Infinity));
  return { without: lowest < 1, withNet, paid, paidFirst: lowest / (1 - share) < 1 };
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
export function backtest({ step, prices }: Prices, start: number, net: Net): Tally {
  const day = 86_400 / step;
  const tally = { loans: 0, without: 0, withNet: 0, paid: 0, paidFirst: 0 };
  for (let at = 0; at + DAYS * day <= prices.length; at += day) {
    const fate = follow(prices.slice(at, at + DAYS * day), start, net);
    tally.loans++;
    for (const what of ['without', 'withNet', 'paid', 'paidFirst'] as const) {
      if (fate[what]) tally[what]++;
    }
  }
  return tally;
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
  ];
}

if (import.meta.main) {
  const { default: year } = await import('../data/xlm.json');
  console.log(report(year).join('\n'));
}
