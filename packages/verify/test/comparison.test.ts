import { describe, expect, test } from 'bun:test';
import { createPosition, parseWad } from '@akkuea/safer-core';
import type { Answer } from '@akkuea/safer-blend';
import {
  debts,
  judgeBlend,
  judgeXoxno,
  renderComparison,
  type BlendRow,
} from '../src/comparison.ts';

const row = (health: string, reported?: string) => ({
  group: 'spoke 1',
  ledger: { sequence: 100, closedAt: 1000 },
  health: parseWad(health),
  account: {
    position: createPosition({ collateral: [], debt: [] }),
    prices: [{ asset: 'A', usd: 1n, observedAt: 940 }],
    ...(reported !== undefined && { reportedHealth: parseWad(reported) }),
  },
});
const blend = (atLimit: Answer, pastLimit: Answer): BlendRow => ({
  ...row('2'),
  limit: { action: 'borrow', index: 0, asset: 'A', limit: 5n, atLimit, pastLimit },
});

test('XOXNO matches only when all 18 decimals do', () => {
  expect(judgeXoxno(row('1.5', '1.5'))).toBe('match');
  expect(judgeXoxno(row('1.5', '1.500000000000000001'))).toBe('mismatch');
});

describe('Blend', () => {
  test.each([
    ['match', 'healthy', 'unhealthy'],
    ['mismatch', 'unhealthy', 'unhealthy'],
    ['mismatch', 'healthy', 'healthy'],
    ['inconclusive', { stoppedBy: 1207 }, 'unhealthy'],
    ['inconclusive', 'healthy', { stoppedBy: null }],
  ] as const)('is a %s when the pool says %p, then %p', (verdict, atLimit, pastLimit) => {
    expect(judgeBlend(blend(atLimit, pastLimit))).toBe(verdict);
  });

  test('is inconclusive for a position with no room to borrow', () => {
    expect(judgeBlend({ ...row('1'), limit: null })).toBe('inconclusive');
  });
});

describe('the whole run', () => {
  const results = {
    network: 'mainnet',
    xoxno: [row('1.5', '1.5')],
    blend: [blend('healthy', 'unhealthy')],
    skipped: [],
    updates: [],
    symbols: new Map([['A', 'XLM']]),
  };

  test('passes when both protocols agreed at least once and never differed', () => {
    expect(renderComparison(results).passed).toBeTrue();
  });

  test('fails when a protocol differed, or had nothing to compare', () => {
    const wrong = [...results.blend, blend('healthy', 'healthy')];
    expect(renderComparison({ ...results, blend: wrong }).passed).toBeFalse();
    expect(renderComparison({ ...results, xoxno: [] }).passed).toBeFalse();
  });

  test('says nothing about a protocol that was left out', () => {
    const { text, passed } = renderComparison({ ...results, xoxno: null });
    expect(passed).toBeTrue();
    expect(text).not.toContain('## XOXNO');
  });

  test('reports the positions, what it could not read, and how often prices change', () => {
    const { text } = renderComparison({
      ...results,
      skipped: ['no usable price for A'],
      updates: [{ asset: 'XLM', source: 'Reflector', age: 60, gaps: [300, 600, 300] }],
    });
    expect(text).toContain('| 1.500000000000000000 | 1.500000000000000000 | 60 s | match |');
    expect(text).toContain('| borrow 5 XLM | healthy | unhealthy | 60 s | match |');
    expect(text).toContain('- no usable price for A');
    expect(text).toContain('| XLM | Reflector | 60 s | 3 | 300 s | 300 s | 600 s |');
  });
});

test('says how much of each pool was found, and who could use a safety net', () => {
  const value = parseWad('25');
  const position = createPosition({
    collateral: [],
    debt: [{ market: 'A', asset: 'A', amount: value, value, weighted: value }],
  });
  const one = blend('healthy', 'unhealthy');
  const { text } = renderComparison({
    network: 'mainnet',
    xoxno: null,
    blend: [
      {
        ...one,
        group: 'pool 1',
        account: { ...one.account, position },
        readiness: { repay: { lift: null, worth: parseWad('5'), accepted: true }, add: null },
      },
    ],
    skipped: [],
    updates: [],
    symbols: new Map(),
    pools: [
      { group: 'pool 1', owed: parseWad('100') },
      { group: 'pool 2', owed: 0n },
    ],
  });
  expect(text).toContain('| pool 1 | $100 | $25 | 25.0% |');
  expect(text).toContain('| pool 2 | $0 | $0 | 0% |');
  expect(text).toContain('| Blend | 1 | 1 | 0 | 1 |');
});

test('sums debts without saying whose they are', () => {
  const owing = (amount: string) => {
    const value = parseWad(amount);
    const leg = { market: 'A', asset: 'A', amount: value, value, weighted: value };
    const position = createPosition({ collateral: [], debt: [leg] });
    const { account, ...rest } = row('1.5');
    return { ...rest, account: { ...account, position } };
  };
  expect(debts([owing('10'), owing('970'), owing('20')])).toEqual(['$1000', '97.0%', '$20']);
  expect(debts([])).toEqual(['$0', '0%', '$0']);
});
