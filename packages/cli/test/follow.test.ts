import { expect, test } from 'bun:test';
import { createPosition, parseWad } from '@akkuea/safer-core';
import { follow } from '../src/follow.ts';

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

/** Follows a loan through these healths. It has no end of its own, so the test stops waiting for it. */
async function following(healths: string[], once = false) {
  const heard: string[] = [];
  const said: string[] = [];
  let finish: () => void = () => undefined;
  const finished = new Promise<null>((done) => {
    finish = () => {
      done(null);
    };
  });
  const read = () => {
    const health = healths.shift();
    if (health !== undefined) return Promise.resolve(loanAt(health));
    finish();
    return new Promise<never>(() => undefined);
  };
  const end = await Promise.race([
    follow(read, {
      every: 1,
      once,
      warn: wad('1.25'),
      subject: 'Your loan',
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
