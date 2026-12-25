import { describe, expect, test } from 'bun:test';
import { formatWad, healthFactor, parseWad } from '@akkuea/safer-core';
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
} from '../src/client/risk.ts';
import type { ValuedLoan } from '../src/shared/loans.ts';

const NOW = 1_800_000_000;
const [near, middle, far] = exampleLookup(NOW).loans as [ValuedLoan, ValuedLoan, ValuedLoan];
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

describe('levels', () => {
  test('follow the distance', () => {
    expect([near, middle, far].map(levelOf)).toEqual(['edge', 'close', 'room']);
  });

  test('an old price takes away a good answer, but never a bad one', () => {
    const hours = (loan: ValuedLoan) => levelOf(priceAge(loan, 2 * 3600));
    expect([near, middle, far].map(hours)).toEqual(['edge', 'unsure', 'unsure']);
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
