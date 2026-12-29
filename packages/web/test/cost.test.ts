import { describe, expect, test } from 'bun:test';
import { createPosition, formatWad, healthFactor, parseWad, WAD } from '@akkuea/safer-core';
import { costAt, positionAt } from '../src/client/cost.ts';
import { exampleLookup } from '../src/client/example.ts';
import { triggers } from '../src/client/risk.ts';
import { calm, noTrial, type State } from '../src/client/state.ts';
import { page } from '../src/client/views/shell.ts';
import type { ValuedLoan } from '../src/shared/loans.ts';
import { hardCases, only } from './sandbox.ts';

const NOW = 1_800_000_000;
const [xoxno, , blend] = exampleLookup(NOW).loans as [ValuedLoan, ValuedLoan, ValuedLoan];
const cases = hardCases(NOW) as Record<string, ValuedLoan>;
const shows = (value: bigint | undefined) => formatWad(value ?? 0n);

const words = (loan: ValuedLoan, move = 0) => {
  const state: State = {
    route: { page: 'loan', of: '1', loan: loan.id },
    language: 'en',
    dark: true,
    now: NOW,
    reading: { status: 'ready', of: '1', lookup: only(loan), readAt: NOW, again: 'no' },
    search: { text: '', invalid: false },
    fall: 0,
    trial: { ...noTrial, move },
    scenario: {},
    ...calm,
  };
  return page(state)
    .text.replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
};

describe('positionAt', () => {
  const [trigger] = triggers(xoxno);

  test('stops at the line until the price goes past it', () => {
    const line = positionAt(xoxno, trigger, 0n);
    expect(formatWad(healthFactor(line) ?? 0n, 6)).toBe('1.000000');
    expect(positionAt(xoxno, trigger, trigger?.distance ?? 0n)).toEqual(line);
    expect(healthFactor(positionAt(xoxno, trigger, parseWad('0.2')))).toBeLessThan(WAD);
  });

  test('lowers all the collateral when no single price gets there', () => {
    expect(formatWad(healthFactor(positionAt(xoxno, undefined, 0n)) ?? 0n, 6)).toBe('1.000000');
  });
});

describe('costAt', () => {
  test('is one figure on XOXNO', () => {
    const cost = costAt(xoxno, positionAt(xoxno, triggers(xoxno)[0], 0n));
    expect([shows(cost?.lost), shows(cost?.repaid), cost?.early]).toEqual([
      '82.57',
      '737.95',
      undefined,
    ]);
  });

  test('is a range on Blend', () => {
    const cost = costAt(blend, positionAt(blend, triggers(blend)[0], 0n));
    expect([shows(cost?.early), shows(cost?.lost), shows(cost?.repaid)]).toEqual([
      '7.66',
      '90.13',
      '627.00',
    ]);
  });

  test('is nothing when the rules are unknown, or there is nothing to take', () => {
    const unknown = { ...xoxno };
    delete unknown.liquidation;
    expect(costAt(unknown, xoxno.position)).toBeNull();
    expect(costAt(blend, createPosition({ collateral: [], debt: [] }))).toBeNull();
  });
});

describe('the page of a loan', () => {
  test('says what a liquidation costs, and what it depends on', () => {
    const text = words(xoxno);
    expect(text).toContain('When it starts, with XLM at $0.1152.');
    expect(text).toContain('You would lose up to $82.57 3.9% of your collateral');
    expect(text).toContain('Debt they pay for you $737.95 of $1,555.00');
    expect(words(blend)).toContain('You would lose $90.13 if nobody does for 17 minutes');
  });

  test('follows the price past the line', () => {
    expect(words(xoxno, 100)).toContain('If nobody starts it until XLM is at $0.1071.');
  });

  test('uses today when liquidation is open, and all collateral when no price leads there', () => {
    expect(words(cases['open'] ?? xoxno)).toContain('At the prices in use now.');
    const { position } = xoxno;
    const debt = position.debt.map((leg) => ({
      ...leg,
      asset: 'XLM',
      value: leg.value / 9n,
      weighted: leg.weighted / 9n,
    }));
    const calm = { ...xoxno, position: createPosition({ ...position, debt }) };
    expect(triggers(calm)).toEqual([]);
    expect(words(calm)).toContain('if all your collateral loses value alike.');
  });

  test('warns when the collateral would not cover the debt', () => {
    expect(words(xoxno, 500)).toContain('you could lose all of it.');
  });
});
