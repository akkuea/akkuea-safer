import { expect, test } from 'bun:test';
import { createPosition, parseWad } from '@akkuea/safer-core';
import { choose } from '../src/choose.ts';

const candidate = (health: string, group = 'a', debts = ['USDC']) => ({
  group,
  account: {
    position: createPosition({
      collateral: [
        {
          market: 'XLM',
          asset: 'XLM',
          amount: 1n,
          value: parseWad(health),
          weighted: parseWad(health),
        },
      ],
      debt: debts.map((market, index) => {
        const value = index === 0 ? parseWad('1') : 0n;
        return { market, asset: market, amount: value, value, weighted: value };
      }),
    }),
    prices: [],
  },
});

test('takes half by the lowest health, and the rest by what is new about them', () => {
  const plain = ['5', '1.1', '1.2', '3', '4'].map((health) => candidate(health));
  const other = candidate('9', 'b');
  const several = candidate('8', 'a', ['USDC', 'EURC']);
  const chosen = choose([...plain, other, several], 4);
  expect(chosen).toHaveLength(4);
  expect(chosen.slice(0, 2)).toEqual([candidate('1.1'), candidate('1.2')]);
  expect(chosen).toContain(other);
  expect(chosen).toContain(several);
});

test('leaves out whoever owes nothing', () => {
  expect(choose([candidate('2', 'a', [])], 4)).toEqual([]);
});

test('takes everyone when there are few', () => {
  expect(choose([candidate('2'), candidate('3'), candidate('4')], 20)).toHaveLength(3);
});
