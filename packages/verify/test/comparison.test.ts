import { describe, expect, test } from 'bun:test';
import { createPosition, parseWad } from '@akkuea/safer-core';
import type { Answer } from '../src/blend-limit.ts';
import { judgeBlend, judgeXoxno, renderComparison, type BlendRow } from '../src/comparison.ts';

const row = (health: string, reported?: string) => ({
  id: '7',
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
  limit: { asset: 'A', limit: 5n, atLimit, pastLimit },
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
  const xoxno = [row('1.5', '1.5')];
  const agreeing = [blend('healthy', 'unhealthy')];

  test('passes when both protocols agreed at least once and never differed', () => {
    expect(renderComparison({ xoxno, blend: agreeing, skipped: [] }).passed).toBeTrue();
  });

  test('fails when a protocol differed, or had nothing to compare', () => {
    const wrong = [...agreeing, blend('healthy', 'healthy')];
    expect(renderComparison({ xoxno, blend: wrong, skipped: [] }).passed).toBeFalse();
    expect(renderComparison({ xoxno: [], blend: agreeing, skipped: [] }).passed).toBeFalse();
  });

  test('lists what it could not read', () => {
    const skipped = [{ name: 'xoxno-9', reason: 'no usable price' }];
    const { text } = renderComparison({ xoxno, blend: agreeing, skipped });
    expect(text).toContain('- xoxno-9: no usable price');
    expect(text).toContain(
      '| 7 | 100 | 0 + 0 | 1.500000000000000000 | 1.500000000000000000 | 60 s |',
    );
  });
});
