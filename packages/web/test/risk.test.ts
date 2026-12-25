import { describe, expect, test } from 'bun:test';
import { createPosition, formatWad, healthFactor, parseWad, WAD } from '@akkuea/safer-core';
import * as fc from 'fast-check';
import { positions, targets } from '../../core/test/arbitrary.ts';
import { exampleLookup } from '../src/client/example.ts';
import {
  applyPlan,
  byUrgency,
  disagrees,
  firstPlan,
  levelOf,
  mostFor,
  moved,
  planFor,
  roomFor,
  triggers,
  wayBack,
} from '../src/client/risk.ts';
import type { ValuedLoan } from '../src/shared/loans.ts';
import { hardCases } from './sandbox.ts';

const NOW = 1_800_000_000;
const [near, middle, far] = exampleLookup(NOW).loans as [ValuedLoan, ValuedLoan, ValuedLoan];
const dollars = hardCases(NOW)['dollars'] as ValuedLoan;
const percentOf = (share: bigint | null | undefined) => formatWad((share ?? 0n) * 100n, 2);

const priceAge = (loan: ValuedLoan, seconds: number): ValuedLoan => ({
  ...loan,
  prices: loan.prices.map((price) => ({ ...price, observedAt: NOW - seconds })),
});
const owing = (loan: ValuedLoan, factor: bigint): ValuedLoan => ({
  ...loan,
  position: {
    ...loan.position,
    debt: loan.position.debt.map((leg) => ({ ...leg, weighted: leg.weighted * factor })),
  },
});

describe('triggers', () => {
  test('lists the falls and the rises, nearest first', () => {
    expect(
      triggers(near).map(({ asset, direction, distance }) => [
        asset,
        direction,
        percentOf(distance),
      ]),
    ).toEqual([
      ['XLM', 'falls', '3.20'],
      ['USDC', 'rises', '3.31'],
    ]);
    expect(formatWad(triggers(near)[0]?.price ?? 0n, 6)).toBe('0.115185');
  });

  test('leaves out what would take more than a doubling', () => {
    expect(triggers(far).map(({ asset }) => asset)).toEqual(['XLM']);
  });

  test('has none once a loan can be liquidated', () => {
    expect(triggers(owing(near, 2n))).toEqual([]);
  });
});

describe('an asset that follows a currency', () => {
  const first = (loan: ValuedLoan) => triggers(loan)[0]?.asset;
  const calling = (asset: string, name: string): ValuedLoan => ({
    ...dollars,
    names: { ...dollars.names, [asset]: name },
  });
  const worth = (usd: string): ValuedLoan => ({
    ...dollars,
    prices: dollars.prices.map((price) =>
      price.asset === 'USDC' ? { ...price, usd: parseWad(usd) } : price,
    ),
  });
  const lending = (factor: bigint): ValuedLoan => ({
    ...dollars,
    position: createPosition({
      collateral: dollars.position.collateral.map((leg) => ({
        ...leg,
        weighted: (leg.weighted * factor) / 1000n,
      })),
      debt: dollars.position.debt,
    }),
  });

  test('comes after one that moves, even when it is a little nearer', () => {
    expect(
      triggers(dollars).map(({ asset, direction, distance }) => [
        asset,
        direction,
        percentOf(distance),
      ]),
    ).toEqual([
      ['XLM', 'rises', '10.45'],
      ['USDC', 'falls', '9.46'],
    ]);
  });

  test('does not take away the answer for hours without a new price', () => {
    expect(levelOf(dollars)).toBe('close');
    expect(levelOf(priceAge(middle, 23 * 3600))).toBe('close');
    expect(levelOf(priceAge(middle, 25 * 3600))).toBe('unsure');
    expect(levelOf(priceAge(dollars, 2 * 3600))).toBe('unsure');
  });

  test('still says when it is about to end the loan', () => {
    const tight: ValuedLoan = {
      ...far,
      position: createPosition({
        collateral: [
          { market: 'USDC', asset: 'USDC', amount: WAD, value: 100n * WAD, weighted: 100n * WAD },
        ],
        debt: [
          { market: 'EURC', asset: 'EURC', amount: WAD, value: 98n * WAD, weighted: 98n * WAD },
          { market: 'XLM', asset: 'XLM', amount: WAD, value: WAD, weighted: WAD },
        ],
      }),
    };
    expect(first(tight)).toBe('USDC');
    expect(levelOf(tight)).toBe('edge');
    expect(levelOf(lending(950n))).toBe('edge');
  });

  test.each([
    // As mainnet priced them on 25 December 2026, some hours before.
    ['USDT0', '0.999408'],
    ['USST', '1.009055'],
    ['EURC', '1.069753'],
    ['USTRY', '1.083954'],
    ['SUSDE', '1.265184'],
    ['USTRY-USDC LP', '2.092540'],
  ])('is known on mainnet: %s', (name, usd) => {
    const loan = { ...calling('USDC', name), prices: worth(usd).prices };
    expect(first(loan)).toBe('XLM');
    expect(levelOf(loan)).toBe('close');
  });

  test('counts as any other once it stops following, and when nobody knows it', () => {
    expect(first(worth('0.96'))).toBe('USDC');
    expect(first(worth('1.04'))).toBe('USDC');
    expect(first(calling('USDC', 'USDX'))).toBe('USDC');
    expect(first(calling('USDC', 'constructor'))).toBe('USDC');
  });

  test('is not what brought an open loan down', () => {
    expect(wayBack(lending(900n))).toEqual({ asset: 'XLM', direction: 'rises' });
    expect(wayBack(owing(near, 2n))).toEqual({ asset: 'XLM', direction: 'falls' });
  });
});

describe('levels', () => {
  test('follow the distance', () => {
    expect([near, middle, far].map(levelOf)).toEqual(['edge', 'close', 'room']);
  });

  test('an old price takes away a good answer, but never a bad one', () => {
    const hours = (loan: ValuedLoan) => levelOf(priceAge(loan, 2 * 3600));
    expect([near, middle, far].map(hours)).toEqual(['edge', 'close', 'unsure']);
    expect(hours(owing(near, 2n))).toBe('open');
  });

  test('a loan without debt has nothing to lose', () => {
    expect(levelOf({ ...near, position: { ...near.position, debt: [] } })).toBe('none');
  });

  test('put the most urgent first', () => {
    const open = owing(near, 2n);
    const idle = { ...near, position: { ...near.position, debt: [] } };
    expect([idle, far, middle, open, near].sort(byUrgency)).toEqual([
      open,
      near,
      middle,
      far,
      idle,
    ]);
  });
});

test('counts a move in thousandths', () => {
  expect([moved(-32), moved(0), moved(100)]).toEqual(['0.968', '1', '1.1'].map(parseWad));
});

test('notices when the protocol says something else', () => {
  const factor = healthFactor(near.position);
  expect(disagrees(near)).toBe(false);
  expect(disagrees({ ...near, reportedHealth: factor })).toBe(false);
  expect(disagrees({ ...near, reportedHealth: (factor ?? 0n) + 1n })).toBe(true);
});

describe('plans', () => {
  test('start with repaying the largest debt', () => {
    const plan = firstPlan(near.position);
    expect(plan).toEqual({ kind: 'repay', market: 'USDC', amount: parseWad('484') });
    if (!plan) return;
    const after = applyPlan(near.position, plan);
    expect(healthFactor(after)).toBe(parseWad('1.5'));
    expect(percentOf(roomFor(after, { asset: 'XLM', direction: 'falls' }))).toBe('33.33');
  });

  test('repay everything when nothing less is enough', () => {
    const small = planFor(far.position, { kind: 'repay', market: 'EURC' }, parseWad('10'));
    expect(small.amount).toBe(parseWad('300'));
  });

  test('never fall short of the goal by rounding what is shown', () => {
    // A trillionth, for the rounding of the leg that changes.
    const tolerance = 10n ** 6n;
    fc.assert(
      fc.property(positions, targets, fc.constantFrom('repay', 'add'), (position, goal, kind) => {
        const market = kind === 'repay' ? 'debt-0' : 'collateral-0';
        const plan = planFor(position, { kind, market }, goal);
        const most = mostFor(position, plan);
        expect(plan.amount).toBeLessThanOrEqual(most);
        const after = healthFactor(applyPlan(position, plan));
        if (plan.amount < most) expect(after ?? goal).toBeGreaterThanOrEqual(goal - tolerance);
      }),
    );
  });
});

test('knows when no move that way can start a liquidation', () => {
  expect(roomFor(near.position, { asset: 'XLM', direction: 'rises' })).toBeNull();
  expect(roomFor(near.position, { asset: 'BTC', direction: 'falls' })).toBeNull();
  expect(percentOf(roomFor(near.position, { asset: 'USDC', direction: 'rises' }))).toBe('3.31');
  expect(roomFor(near.position, { asset: 'USDC', direction: 'falls' })).toBeNull();
});
