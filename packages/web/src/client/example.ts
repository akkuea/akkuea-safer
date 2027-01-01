import { createPosition, mulDiv, parseWad, WAD, type Leg, type Price } from '@akkuea/safer-core';
import type { LiquidationTerms } from '@akkuea/safer-xoxno/liquidation';
import type { Lookup, Source, ValuedLoan } from '../shared/loans.ts';

/** Invented prices, in dollars. */
const PRICES = { XLM: '0.119', USDC: '1', EURC: '1.07', PYUSD: '1' } as const;
type Name = keyof typeof PRICES;

/** What a year adds to each, in the same invented world. */
const RATES = {
  collateral: { XLM: '0.0004', USDC: '0.041', EURC: '0.019', PYUSD: '0.03' },
  debt: { XLM: '0.021', USDC: '0.074', EURC: '0.052', PYUSD: '0.068' },
} as const;

/** The rules of the first group of assets of XOXNO on mainnet, in December 2026. */
const TERMS: LiquidationTerms = {
  bonuses: { XLM: 900, USDC: 400, EURC: 500, PYUSD: 500 },
  targetHealth: parseWad('1.15'),
  lowestHealth: parseWad('0.9'),
  growth: 1500,
};

interface Draft {
  readonly asset: Name;
  readonly amount: string;
  /** The share that counts toward health. */
  readonly weight: string;
  /** Minutes since its price was observed. */
  readonly age: number;
}

const leg =
  (rounding: 'down' | 'up') =>
  ({ asset, amount, weight }: Draft): Leg => {
    const value = mulDiv(parseWad(amount), parseWad(PRICES[asset]), WAD, rounding);
    return {
      market: asset,
      asset,
      amount: parseWad(amount),
      value,
      weighted: mulDiv(value, parseWad(weight), WAD, rounding),
    };
  };

const ratesOf = (side: keyof typeof RATES, drafts: readonly Draft[]) =>
  Object.fromEntries(drafts.map(({ asset }) => [asset, parseWad(RATES[side][asset])]));

export function inventedLoan(
  id: string,
  source: Source,
  closedAt: number,
  collateral: readonly Draft[],
  debt: readonly Draft[],
): ValuedLoan {
  const all = [...collateral, ...debt];
  const prices = new Map(
    all.map(({ asset, age }): [string, Price] => [
      asset,
      { asset, usd: parseWad(PRICES[asset]), observedAt: closedAt - age * 60 },
    ]),
  );
  return {
    status: 'valued',
    id,
    source,
    ledger: { sequence: 0, closedAt },
    names: Object.fromEntries(all.map(({ asset }) => [asset, asset])),
    position: createPosition({
      collateral: collateral.map(leg('down')),
      debt: debt.map(leg('up')),
    }),
    prices: [...prices.values()],
    rates: { collateral: ratesOf('collateral', collateral), debt: ratesOf('debt', debt) },
    ...(source.protocol === 'xoxno' && { liquidation: TERMS }),
  };
}

/** The loan of the start page, which nobody has either. A third of the price is left. */
export const startLoan = (): ValuedLoan =>
  inventedLoan(
    'start',
    { protocol: 'xoxno', account: '' },
    0,
    [{ asset: 'XLM', amount: '18000', weight: '0.75', age: 0 }],
    [{ asset: 'USDC', amount: '1071', weight: '1', age: 0 }],
  );

/** Three loans that nobody has, to show what the pages do. */
export function exampleLookup(closedAt: number): Lookup {
  const blend = { protocol: 'blend', pool: '', borrowing: true, supplying: true } as const;
  return {
    network: 'mainnet',
    leftOut: 0,
    loans: [
      inventedLoan(
        'one',
        { protocol: 'xoxno', account: '' },
        closedAt,
        [{ asset: 'XLM', amount: '18000', weight: '0.75', age: 14 }],
        [{ asset: 'USDC', amount: '1555', weight: '1', age: 14 }],
      ),
      inventedLoan(
        'two',
        { protocol: 'xoxno', account: '' },
        closedAt,
        [{ asset: 'EURC', amount: '3200', weight: '0.79', age: 48 }],
        [{ asset: 'PYUSD', amount: '2300', weight: '1', age: 21 }],
      ),
      inventedLoan(
        'three',
        { ...blend, name: 'Fixed v2.1' },
        closedAt,
        [
          { asset: 'XLM', amount: '42000', weight: '0.75', age: 3 },
          { asset: 'USDC', amount: '500', weight: '0.95', age: 3 },
        ],
        [
          { asset: 'USDC', amount: '1100', weight: '1.0526315789', age: 3 },
          { asset: 'EURC', amount: '300', weight: '1.0526315789', age: 3 },
        ],
      ),
    ],
  };
}
