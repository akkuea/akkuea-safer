import type { ValuedLoan } from '../src/shared/loans.ts';
import type { Failure, Loan, Lookup } from '../src/shared/loans.ts';
import { exampleLookup, inventedLoan } from '../src/client/example.ts';

/** Loans in every state that is hard to meet on a real network. */
export function hardCases(closedAt: number): Record<string, Loan> {
  const [near, middle] = exampleLookup(closedAt).loans as [ValuedLoan, ValuedLoan];
  const as = (account: string, loan: Partial<ValuedLoan>): ValuedLoan => ({
    ...near,
    id: `xoxno-${account}`,
    source: { protocol: 'xoxno', account },
    ...loan,
  });
  const { collateral, debt } = near.position;
  return {
    open: as('1', {
      position: {
        ...near.position,
        debt: debt.map((leg) => ({ ...leg, weighted: (leg.weighted * 107n) / 100n })),
      },
    }),
    old: as('2', {
      position: {
        ...near.position,
        debt: debt.map((leg) => ({ ...leg, weighted: (leg.weighted * 80n) / 100n })),
      },
      prices: near.prices.map((price) => ({ ...price, observedAt: closedAt - 160 * 60 })),
    }),
    noDebt: as('3', { position: { ...near.position, debt: [] } }),
    disagreement: as('4', { reportedHealth: 1_200000000000000000n }),
    unpriced: {
      status: 'unpriced',
      id: 'xoxno-5',
      source: { protocol: 'xoxno', account: '5' },
      ledger: middle.ledger,
      names: middle.names,
      asset: 'EURC',
      holdings: middle.position,
    },
    frozen: as('6', {
      position: { ...near.position, collateral, debt },
      id: 'blend-frozen',
      source: { protocol: 'blend', pool: '', name: 'Frozen', borrowing: false, supplying: false },
    }),
    // USDC can fall 9.4% and XLM can rise 10.4%, but only one of them ever does. Its price is hours
    // old, as on mainnet.
    dollars: inventedLoan(
      'xoxno-7',
      { protocol: 'xoxno', account: '7' },
      closedAt,
      [{ asset: 'USDC', amount: '1500', weight: '0.85', age: 170 }],
      [{ asset: 'XLM', amount: '9700', weight: '1', age: 14 }],
    ),
    longName: {
      ...middle,
      id: 'xoxno-8',
      source: { protocol: 'xoxno', account: '8' },
      names: { ...middle.names, EURC: 'xSolvBTC-SolvBTC LP' },
    },
    paused: as('9', {
      id: 'blend-paused',
      source: { protocol: 'blend', pool: '', name: 'Paused', borrowing: false, supplying: true },
    }),
  };
}

export const only = (loan: Loan): Lookup => ({ network: 'mainnet', loans: [loan], leftOut: 0 });
export const failures: readonly Failure[] = ['invalid', 'busy', 'unreachable'];
