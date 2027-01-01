import { describe, expect, test } from 'bun:test';
import {
  createPosition,
  healthAfterOffset,
  healthFactor,
  lowestForOffset,
  offsetToReach,
  parseWad,
  reserveIn,
  withPrices,
  type Leg,
} from '../src/index.ts';

const leg = (market: string, amount: string, weight: string): Leg => {
  const value = parseWad(amount);
  return {
    market,
    asset: market,
    amount: value,
    value,
    weighted: (value * parseWad(weight)) / parseWad('1'),
  };
};
/** Owes 100 dollars, and holds 30 of them and 150 in XLM. Health is (117 + 24) / 100. */
const loan = createPosition({
  collateral: [leg('XLM', '150', '0.78'), leg('USDC', '30', '0.8')],
  debt: [leg('USDC', '100', '1')],
});
/** What XOXNO lends: 75% of the XLM, and 76% of the dollars. */
const lends = new Map([
  ['XLM', parseWad('112.5')],
  ['USDC', parseWad('22.8')],
]);
const wad = parseWad;

test('finds the collateral that could repay a debt', () => {
  expect(reserveIn(loan, 'USDC')?.amount).toBe(wad('30'));
  expect(reserveIn(loan, 'EURC')).toBeNull();
  const empty = createPosition({ collateral: [leg('USDC', '0', '0.8')], debt: loan.debt });
  expect(reserveIn(empty, 'USDC')).toBeNull();
});

describe('healthAfterOffset', () => {
  test('takes the collateral away with the debt', () => {
    expect(healthFactor(loan)).toBe(wad('1.41'));
    // (141 - 24) / 70
    expect(healthAfterOffset(loan, 'USDC', wad('30'), wad('1.41'))).toBe(1_671428571428571428n);
    // At a health of 1.20 the XLM counts for 96, so 96 / 70.
    expect(healthAfterOffset(loan, 'USDC', wad('30'), wad('1.20'))).toBe(1_371428571428571428n);
  });

  test('is null once nothing is owed', () => {
    const rich = createPosition({ collateral: [leg('USDC', '100', '0.8')], debt: loan.debt });
    expect(healthAfterOffset(rich, 'USDC', wad('100'), wad('1'))).toBeNull();
  });
});

describe('offsetToReach', () => {
  test('is what takes health from one to the other, to the last unit', () => {
    const amount = offsetToReach(loan, 'USDC', wad('1.20'), wad('1.30')) ?? 0n;
    expect(amount).toBe(wad('20'));
    expect(healthAfterOffset(loan, 'USDC', amount, wad('1.20'))).toBe(wad('1.30'));
  });

  test('is null when all of the debt is not enough, or when it would not help', () => {
    expect(offsetToReach(loan, 'USDC', wad('0.5'), wad('2'))).toBeNull();
    // A dollar that counts for 80 cents helps nobody whose goal is under 0.80.
    expect(offsetToReach(loan, 'USDC', wad('0.5'), wad('0.7'))).toBeNull();
  });

  test('refuses a goal that is no better', () => {
    expect(() => offsetToReach(loan, 'USDC', wad('1.2'), wad('1.2'))).toThrow(RangeError);
    expect(() => offsetToReach(loan, 'USDC', 0n, wad('1.2'))).toThrow(RangeError);
  });
});

describe('lowestForOffset', () => {
  test('is the health where the rest stops backing what is left', () => {
    // 70 are left, and the XLM backs them while it counts for 70 × 117 / 112.5.
    const lowest = lowestForOffset(loan, 'USDC', wad('30'), lends) ?? 0n;
    expect(lowest).toBe(wad('0.968'));
    const fall = (lowest * wad('1')) / wad('1.41');
    expect(fall).toBeLessThan(wad('1'));
    const priced = withPrices(loan, new Map([['XLM', wad('0.622223')]]));
    expect(healthFactor(priced)).toBeGreaterThanOrEqual(lowest);
  });

  test('is higher for a smaller repayment', () => {
    // 90 are left, 15.2 on the 20 dollars that stay, so the XLM has to back 74.8.
    expect(lowestForOffset(loan, 'USDC', wad('10'), lends)).toBe(wad('1.01792'));
  });

  test('is zero when what stays is enough alone, and null when nothing would do', () => {
    const rich = createPosition({
      collateral: [leg('USDC', '400', '0.8')],
      debt: [leg('USDC', '100', '1')],
    });
    expect(lowestForOffset(rich, 'USDC', wad('50'), new Map([['USDC', wad('304')]]))).toBe(0n);
    expect(lowestForOffset(rich, 'USDC', wad('50'), new Map())).toBeNull();
    expect(lowestForOffset(loan, 'USDC', wad('31'), lends)).toBeNull();
  });
});

test('needs the same asset on both sides', () => {
  expect(() => healthAfterOffset(loan, 'XLM', 1n, wad('1'))).toThrow('both hold and owe');
  expect(() => offsetToReach(loan, 'EURC', 1n, wad('1'))).toThrow(RangeError);
  expect(lowestForOffset(loan, 'EURC', 1n, lends)).toBeNull();
  expect(lowestForOffset(loan, 'XLM', 1n, lends)).toBeNull();
  const paid = createPosition({
    collateral: loan.collateral,
    debt: [leg('USDC', '0', '1'), leg('EURC', '5', '1')],
  });
  expect(lowestForOffset(paid, 'USDC', 0n, lends)).toBeNull();
});

/** Loans of a few units, where every rounding shows. One unit of weight is one of health times the debt. */
describe('to the last unit', () => {
  const WAD = parseWad('1');
  const small = (held: [amount: bigint, weighted: bigint], owed: [bigint, bigint], other: bigint) =>
    createPosition({
      collateral: [
        { market: 'U', asset: 'U', amount: held[0], value: held[0], weighted: held[1] },
        { market: 'X', asset: 'X', amount: 9n, value: 9n, weighted: other },
      ],
      debt: [{ market: 'U', asset: 'U', amount: owed[0], value: owed[0], weighted: owed[1] }],
    });
  const each = (upTo: number, from = 1) =>
    Array.from({ length: upTo - from + 1 }, (_, index) => BigInt(index + from));
  function* loans() {
    for (const amount of each(4))
      for (const weighted of each(4))
        for (const owed of each(5))
          for (const counts of each(6)) yield small([amount, weighted], [owed, counts], 7n);
  }

  test('a reserve of one unit is one', () => {
    expect(reserveIn(small([1n, 1n], [1n, 1n], 7n), 'U')?.amount).toBe(1n);
  });

  test('never says that health ends higher than it does, and is a unit away at most', () => {
    for (const loan of loans()) {
      const [[held], [owed]] = [loan.collateral, loan.debt] as const;
      if (!held || !owed) throw new Error('it has both');
      for (const paid of each(Number(held.amount < owed.amount ? held.amount : owed.amount))) {
        // All of it in fractions over the same number, so nothing is rounded.
        const over = held.amount * owed.amount;
        const left = owed.weighted * over - owed.weighted * paid * held.amount;
        const stays = (owed.weighted * 2n + 3n) * over - held.weighted * paid * owed.amount;
        // Health of (2 × the debt + 3) over the debt, before.
        const from = ((owed.weighted * 2n + 3n) * WAD) / owed.weighted;
        const after = healthAfterOffset(loan, 'U', paid, from);
        if (left === 0n) expect(after).toBeNull();
        else if (after !== null) expect(after * left <= stays * WAD).toBeTrue();
        else throw new Error('something is still owed');
      }
    }
  });

  test('asks for what reaches the goal, and never for a unit more than that takes', () => {
    for (const loan of loans()) {
      const [[held], [owed]] = [loan.collateral, loan.debt] as const;
      if (!held || !owed) throw new Error('it has both');
      for (const [from, target] of [
        [1n, 2n * WAD],
        [WAD, 2n * WAD],
        [WAD, 3n * WAD],
      ] as const) {
        /** Whether repaying that much is enough, in whole numbers. */
        const reaches = (paid: bigint) =>
          owed.weighted * from * held.amount * owed.amount -
            held.weighted * paid * owed.amount * WAD >=
          (owed.weighted * owed.amount - owed.weighted * paid) * target * held.amount;
        const needed = each(Number(owed.amount)).find(reaches) ?? null;
        const isWorse = target * owed.weighted * held.amount <= WAD * held.weighted * owed.amount;
        expect(offsetToReach(loan, 'U', from, target)).toBe(isWorse ? null : needed);
      }
    }
    // The least that it can gain.
    expect(offsetToReach(small([1n, 1n], [1n, 1n], 7n), 'U', WAD, WAD + 1n)).toBe(1n);
  });

  test('never says that the protocol takes what it would refuse', () => {
    let some = 0;
    for (const loan of loans()) {
      const [[held, other], [owed]] = [loan.collateral, loan.debt] as const;
      if (!held || !owed || !other) throw new Error('it has all three');
      for (const [lentOnReserve, lentOnOther] of [
        [0n, 5n],
        [1n, 5n],
        [2n, 6n],
        [3n, 1n],
      ] as const) {
        const lends = new Map([
          ['U', lentOnReserve],
          ['X', lentOnOther],
        ]);
        for (const paid of each(Number(held.amount < owed.amount ? held.amount : owed.amount))) {
          const lowest = lowestForOffset(loan, 'U', paid, lends) ?? 0n;
          // What is left of the debt, less what the rest of the reserve backs, over the same number.
          const over = held.amount * owed.amount;
          const needed =
            owed.weighted * (owed.amount - paid) * held.amount -
            lentOnReserve * (held.amount - paid) * owed.amount;
          if (needed <= 0n) continue;
          some++;
          // lowest >= (weight of the other × needed / lent on it + weight of the reserve) / debt
          const least = other.weighted * needed * WAD + held.weighted * WAD * lentOnOther * over;
          expect(lowest * owed.weighted * lentOnOther * over >= least).toBeTrue();
        }
      }
    }
    expect(some).toBeGreaterThan(1000);
  });

  test('is zero when the rest backs exactly what is left, and not with a unit less', () => {
    const loan = small([2n, 2n], [5n, 5n], 7n);
    // 4 are left after one. The unit of the reserve that stays backs half of what all of it does.
    expect(lowestForOffset(loan, 'U', 1n, new Map([['U', 8n]]))).toBe(0n);
    expect(lowestForOffset(loan, 'U', 1n, new Map([['U', 6n]]))).toBeNull();
    const one = lowestForOffset(
      loan,
      'U',
      1n,
      new Map([
        ['U', 6n],
        ['X', 1n],
      ]),
    );
    expect(one).toBe((9n * WAD + 4n) / 5n);
  });
});
