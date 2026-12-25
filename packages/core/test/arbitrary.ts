import * as fc from 'fast-check';
import { createPosition, mulDiv, parseWad, WAD, type Leg } from '../src/index.ts';

const ASSETS = ['XLM', 'USDC', 'EURC', 'BTC'];

/** From one cent to ten billion dollars. */
const value = fc.bigInt({ min: WAD / 100n, max: 10n ** 10n * WAD });

function legs(weight: { min: bigint; max: bigint }, rounding: 'down' | 'up', side: string) {
  return fc
    .array(
      fc.record({
        asset: fc.constantFrom(...ASSETS),
        value,
        // From a hundredth of a cent to a hundred thousand dollars.
        price: fc.bigInt({ min: WAD / 10_000n, max: 100_000n * WAD }),
        weight: fc.bigInt(weight),
      }),
      {
        minLength: 1,
        maxLength: 5,
      },
    )
    .map((drafts) =>
      drafts.map((draft, index): Leg => ({
        market: `${side}-${index}`,
        asset: draft.asset,
        amount: mulDiv(draft.value, WAD, draft.price, 'up'),
        value: draft.value,
        weighted: mulDiv(draft.value, draft.weight, WAD, rounding),
      })),
    );
}

/** Positions that repeat assets across markets and on both sides, as real accounts do. */
export const positions = fc
  .record({
    collateral: legs({ min: parseWad('0.3'), max: parseWad('0.98') }, 'down', 'collateral'),
    debt: legs({ min: WAD, max: parseWad('1.6') }, 'up', 'debt'),
  })
  .map(createPosition);

export const targets = fc.bigInt({ min: parseWad('1.01'), max: parseWad('3') });
