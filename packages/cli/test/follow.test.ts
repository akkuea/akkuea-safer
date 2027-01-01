import { expect, test } from 'bun:test';
import { createPosition, parseWad } from '@akkuea/safer-core';
import { follow, type Reading } from '../src/follow.ts';

const wad = parseWad;

/** A loan of 600 USDC, against XLM that is worth what makes health this. */
const loanAt = (health: string) => ({
  ledger: { sequence: 100, closedAt: 1000 },
  account: {
    position: createPosition({
      collateral: [
        {
          market: 'x',
          asset: 'XLM',
          amount: wad('5000'),
          value: wad(health) * 800n,
          weighted: wad(health) * 600n,
        },
      ],
      debt:
        health === '0'
          ? []
          : [
              {
                market: 'u',
                asset: 'USDC',
                amount: wad('600'),
                value: wad('600'),
                weighted: wad('600'),
              },
            ],
    }),
    prices: [
      { asset: 'XLM', usd: (wad(health) * 800n) / 5000n, observedAt: 990 },
      { asset: 'USDC', usd: wad('1'), observedAt: 990 },
    ],
  },
  names: new Map([
    ['XLM', 'XLM'],
    ['USDC', 'USDC'],
  ]),
  target: wad('1.5'),
});

/** Follows a loan through these healths. */
const following = (healths: string[], once = false) =>
  followingAll(
    healths.map((health) => ({ loans: [{ id: '', subject: 'Your loan', loan: loanAt(health) }] })),
    once,
  );

/** Follows loans through these readings. It has no end of its own, so the test stops waiting for it. */
async function followingAll(readings: Reading[], once = false) {
  const heard: string[] = [];
  const said: string[] = [];
  let finish: () => void = () => undefined;
  const finished = new Promise<null>((done) => {
    finish = () => {
      done(null);
    };
  });
  const read = () => {
    const reading = readings.shift();
    if (reading !== undefined) return Promise.resolve(reading);
    finish();
    return new Promise<never>(() => undefined);
  };
  const end = await Promise.race([
    follow(read, {
      every: 1,
      once,
      warn: wad('1.25'),
      subject: 'Your loans',
      say: (line) => said.push(line),
      tell: (text) => Promise.resolve(void heard.push(text)),
    }),
    finished,
  ]);
  return { heard, said, end };
}

test('tells the owner of a loan when health is low, and what would fix it', async () => {
  const { heard, said } = await following(['1.3', '1.2']);
  expect(heard).toEqual([
    'Your loan: health is 1.3000. You will hear when it is below 1.2500.',
    `Your loan: health is 1.2000, below 1.2500.
Liquidation starts if one of these happens
  XLM falls 16.6%, to $0.1600
  USDC rises 20.0%, to $1.2000
Any one of these brings health to 1.50
  repay 120.0000 USDC
  add 1,250.0000 XLM`,
  ]);
  // Anybody may read what it prints, so whose loan it is stays out of it.
  expect(said).toEqual(['Health 1.3000', 'Alerts work.', 'Health 1.2000']);
});

test('tells again when it falls further, and not for every step', async () => {
  const { heard } = await following(['1.3', '1.24', '1.23', '1.24', '1.17', '0.99', '0.98']);
  expect(heard.slice(1).map((text) => text.split('\n')[0])).toEqual([
    'Your loan: health is 1.2400, below 1.2500.',
    'Your loan: health is 1.1700, below 1.2500.',
    'Your loan: health is 0.9900, anyone can liquidate it now.',
  ]);
});

test('with one look it fails when health is low, for whoever repeats it', async () => {
  expect((await following(['1.3'], true)).end).toEqual({ ok: true, text: 'Health 1.3000\n' });
  const low = await following(['1.2'], true);
  expect(low.end).toEqual({ ok: false, text: 'Health 1.2000\n' });
  expect(low.heard).toHaveLength(1);
  expect((await following(['0'], true)).end).toEqual({
    ok: true,
    text: 'Health none, nothing is owed\n',
  });
});

/** Two loans of the same person, `null` for one without a price. */
const both = (one: string | null, other: string | null): Reading => ({
  loans: [
    { id: 'a', subject: 'The first', loan: one === null ? null : loanAt(one) },
    { id: 'b', subject: 'The second', loan: other === null ? null : loanAt(other) },
  ],
});

test('follows all the loans of somebody, and tells about each one by itself', async () => {
  const { heard, said } = await followingAll([
    both('1.3', '2'),
    both('1.2', '2'),
    both('1.2', '1.2'),
    both('1.2', '1.2'),
  ]);
  expect(heard[0]).toBe(
    'The first: health is 1.3000.\nThe second: health is 2.0000. You will hear when one is below 1.2500.',
  );
  expect(heard.slice(1).map((text) => text.split('\n')[0])).toEqual([
    'The first: health is 1.2000, below 1.2500.',
    'The second: health is 1.2000, below 1.2500.',
  ]);
  expect(said[0]).toBe('Health 1.3000; 2.0000');
  expect((await followingAll([both('2', '1.2')], true)).end).toEqual({
    ok: false,
    text: 'Health 2.0000; 1.2000\n',
  });
});

test('notices a loan that is opened later, and says what it leaves out', async () => {
  const none = await followingAll([{ loans: [] }, both('1.2', '2')]);
  expect(none.heard[0]).toBe(
    'Your loans: there are none now. You will hear when one is below 1.2500.',
  );
  expect(none.heard[1]).toStartWith('The first: health is 1.2000, below 1.2500.');
  expect(none.said[0]).toBe('No loans');

  const many = await followingAll([{ ...both('2', '3'), leftOut: 4 }]);
  expect(many.heard[0]).toContain('\n4 more are not watched, because there are too many. You will');
  expect(many.said[0]).toBe('Health 2.0000; 3.0000, and 4 not read');
});

test('says when the protocol has had no price for a while, and keeps looking at the others', async () => {
  const gap = (looks: number) => Array.from({ length: looks }, () => both(null, '2'));
  const unknown =
    'The first: health is unknown, because the protocol has no price for something in it.';
  // Nine looks without a price, one with it, and nine more are two short gaps.
  const short = await followingAll([both('2', '2'), ...gap(9), both('2', '2'), ...gap(9)]);
  expect(short.heard).toHaveLength(1);
  const long = await followingAll([both('2', '2'), ...gap(12)]);
  expect(long.heard.slice(1)).toEqual([unknown]);
  expect((await followingAll([both(null, '2')], true)).end?.ok).toBe(false);
});
