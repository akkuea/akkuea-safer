import type { Answer, LimitCheck } from '@akkuea/safer-blend';
import { formatWad, total, WAD, type LendingAccount } from '@akkuea/safer-core';
import type { LedgerInfo } from '@akkuea/safer-soroban';
import type { PriceUpdates } from './price-updates.ts';

/** A position that was compared. The report numbers them and does not say whose they are. */
export interface Row {
  readonly group: string;
  readonly ledger: LedgerInfo;
  readonly account: LendingAccount;
  readonly health: bigint;
}
export interface BlendRow extends Row {
  /** `null` when the position leaves nothing to take out, so there was no limit to ask about. */
  readonly limit: LimitCheck | null;
}

export interface Results {
  readonly network: string;
  /** `null` for a protocol that was left out of the run. */
  readonly xoxno: readonly Row[] | null;
  readonly blend: readonly BlendRow[] | null;
  /** Positions that could not be valued, and why. */
  readonly skipped: readonly string[];
  readonly updates: readonly PriceUpdates[];
  /** Token symbols by contract address. */
  readonly symbols: ReadonlyMap<string, string>;
}

export type Verdict = 'match' | 'mismatch' | 'inconclusive';

export function judgeXoxno({ health, account }: Row): Verdict {
  return account.reportedHealth === health ? 'match' : 'mismatch';
}

export function judgeBlend({ limit }: BlendRow): Verdict {
  if (!limit) return 'inconclusive';
  const { atLimit, pastLimit } = limit;
  if (atLimit === 'unhealthy' || pastLimit === 'healthy') return 'mismatch';
  return atLimit === 'healthy' && pastLimit === 'unhealthy' ? 'match' : 'inconclusive';
}

/** Markdown tables, and whether every comparison that could be made came out equal. */
export function renderComparison(results: Results): { text: string; passed: boolean } {
  const { network, symbols, skipped, updates } = results;
  const xoxno = results.xoxno?.map((row) => ({ row, verdict: judgeXoxno(row) }));
  const blend = results.blend?.map((row) => ({ row, verdict: judgeBlend(row) }));
  const nameOf = (asset: string) => symbols.get(asset) ?? asset.slice(0, 4);
  const holdings = ({ account: { position } }: Row) =>
    [position.collateral, position.debt]
      .map((legs) => legs.map(({ asset }) => nameOf(asset)).join(' + '))
      .join(' / ');

  const text = [
    `# Comparison with the contracts, on ${network}`,
    ...(xoxno
      ? [
          `## XOXNO: ${tally(xoxno)}`,
          'Our health factor against `get_health_factor`, all 18 decimals.',
          table(
            ['#', 'Ledger', 'Group', 'Holds / owes', 'Safer', 'XOXNO', 'Price ages', 'Result'],
            xoxno.map(({ row, verdict }, index) => [
              String(index + 1),
              String(row.ledger.sequence),
              row.group,
              holdings(row),
              formatWad(row.health, 18),
              formatWad(row.account.reportedHealth ?? 0n, 18),
              priceAges(row),
              verdict,
            ]),
          ),
        ]
      : []),
    ...(blend
      ? [
          `## Blend: ${tally(blend)}`,
          'The most that can be taken out while the position stays healthy by our arithmetic, and what the pool answers to it and to one unit more.',
          table(
            [
              '#',
              'Ledger',
              'Group',
              'Holds / owes',
              'Safer',
              'Limit',
              'At the limit',
              'One unit more',
              'Price ages',
              'Result',
            ],
            blend.map(({ row, verdict }, index) => [
              String(index + 1),
              String(row.ledger.sequence),
              row.group,
              holdings(row),
              formatWad(row.health, 7),
              row.limit
                ? `${row.limit.action} ${row.limit.limit} ${nameOf(row.limit.asset)}`
                : 'nothing to take',
              row.limit ? describe(row.limit.atLimit) : '',
              row.limit ? describe(row.limit.pastLimit) : '',
              priceAges(row),
              verdict,
            ]),
          ),
        ]
      : []),
    '## What they owe',
    'Together, so that nobody can tell whose a loan is.',
    table(
      ['Protocol', 'Loans', 'Debt', 'Largest', 'Half of them owe less than'],
      (
        [
          ['XOXNO', results.xoxno],
          ['Blend', results.blend],
        ] as const
      ).flatMap(([name, rows]) =>
        rows && rows.length > 0 ? [[name, String(rows.length), ...debts(rows)]] : [],
      ),
    ),
    ...(skipped.length > 0
      ? [`## Skipped: ${skipped.length}`, skipped.map((reason) => `- ${reason}`).join('\n')]
      : []),
    ...(updates.length > 0
      ? [
          '## How often the prices behind XOXNO change',
          table(
            ['Asset', 'Source', 'Age', 'Intervals', 'Shortest', 'Median', 'Longest'],
            updates.map(({ asset, source, age, gaps }) => {
              const sorted = gaps.toSorted((a, b) => a - b);
              const at = (part: number) => sorted[Math.floor((sorted.length - 1) * part)] ?? 0;
              const times = [at(0), at(0.5), at(1)].map((gap) => `${gap} s`);
              return [asset, source, `${age} s`, String(gaps.length), ...times];
            }),
          ),
        ]
      : []),
  ].join('\n\n');

  const verdicts = [xoxno, blend]
    .filter((rows) => rows !== undefined)
    .map((rows) => rows.map(({ verdict }) => verdict));
  const passed = verdicts.every((list) => list.includes('match') && !list.includes('mismatch'));
  return { text: `${text}\n`, passed };
}

const tally = (rows: readonly { verdict: Verdict }[]) => {
  const count = (verdict: Verdict) => rows.filter((row) => row.verdict === verdict).length;
  return `${count('match')} match, ${count('mismatch')} differ, ${count('inconclusive')} inconclusive`;
};

/** The debt of all of them, the share of the largest, and the one in the middle. */
export function debts(rows: readonly Row[]): string[] {
  const owed = rows
    .map(({ account }) => total(account.position.debt, 'value'))
    .toSorted((a, b) => (a < b ? -1 : 1));
  const all = owed.reduce((sum, debt) => sum + debt, 0n);
  const largest = owed.at(-1) ?? 0n;
  const middle = owed[Math.floor(owed.length / 2)] ?? 0n;
  const share = all === 0n ? 0n : (largest * 100n * WAD) / all;
  const usd = (value: bigint) => `$${formatWad(value, 0)}`;
  return [usd(all), `${formatWad(share, 1)}%`, usd(middle)];
}

const priceAges = ({ ledger, account }: Row) =>
  account.prices.map(({ observedAt }) => `${ledger.closedAt - observedAt} s`).join(', ');

const describe = (answer: Answer) =>
  typeof answer === 'string' ? answer : `stopped by error ${answer.stoppedBy ?? 'unknown'}`;

const table = (header: string[], rows: string[][]) =>
  [header, header.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
