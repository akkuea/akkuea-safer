import { formatWad, type LendingAccount } from '@akkuea/safer-core';
import type { LedgerInfo } from '@akkuea/safer-soroban';
import type { Answer, LimitCheck } from './blend-limit.ts';

interface Row {
  readonly id: string;
  readonly ledger: LedgerInfo;
  readonly account: LendingAccount;
  readonly health: bigint;
}
export type XoxnoRow = Row;
export interface BlendRow extends Row {
  /** `null` when the position had no room to borrow, so there was no limit to ask about. */
  readonly limit: LimitCheck | null;
}
export interface Skipped {
  readonly name: string;
  readonly reason: string;
}

type Verdict = 'match' | 'mismatch' | 'inconclusive';

export function judgeXoxno({ health, account }: XoxnoRow): Verdict {
  return account.reportedHealth === health ? 'match' : 'mismatch';
}

export function judgeBlend({ limit }: BlendRow): Verdict {
  if (!limit) return 'inconclusive';
  const { atLimit, pastLimit } = limit;
  if (atLimit === 'unhealthy' || pastLimit === 'healthy') return 'mismatch';
  return atLimit === 'healthy' && pastLimit === 'unhealthy' ? 'match' : 'inconclusive';
}

/** Markdown tables, and whether every comparison that could be made came out equal. */
export function renderComparison(results: {
  xoxno: readonly XoxnoRow[];
  blend: readonly BlendRow[];
  skipped: readonly Skipped[];
}): { text: string; passed: boolean } {
  const xoxno = results.xoxno.map((row) => ({ row, verdict: judgeXoxno(row) }));
  const blend = results.blend.map((row) => ({ row, verdict: judgeBlend(row) }));

  const text = [
    '# Comparison with the contracts, on testnet',
    `## XOXNO: ${tally(xoxno)}`,
    'Our health factor against `get_health_factor`, all 18 decimals.',
    table(
      ['Account', 'Ledger', 'Legs', 'Safer', 'XOXNO', 'Oldest price', 'Result'],
      xoxno.map(({ row, verdict }) => [
        row.id,
        String(row.ledger.sequence),
        legs(row),
        formatWad(row.health, 18),
        formatWad(row.account.reportedHealth ?? 0n, 18),
        oldestPrice(row),
        verdict,
      ]),
    ),
    `## Blend: ${tally(blend)}`,
    'The largest further borrow that keeps the position healthy by our arithmetic, and what the pool answers to it and to one unit more.',
    table(
      ['User', 'Ledger', 'Legs', 'Safer', 'Limit', 'At the limit', 'One unit more', 'Result'],
      blend.map(({ row, verdict }) => [
        `${row.id.slice(0, 6)}…${row.id.slice(-4)}`,
        String(row.ledger.sequence),
        legs(row),
        formatWad(row.health, 7),
        row.limit ? String(row.limit.limit) : 'none',
        row.limit ? describe(row.limit.atLimit) : '',
        row.limit ? describe(row.limit.pastLimit) : '',
        verdict,
      ]),
    ),
    ...(results.skipped.length > 0
      ? [
          `## Skipped: ${results.skipped.length}`,
          results.skipped.map(({ name, reason }) => `- ${name}: ${reason}`).join('\n'),
        ]
      : []),
  ].join('\n\n');

  const verdicts = [xoxno, blend].map((rows) => rows.map(({ verdict }) => verdict));
  const passed = verdicts.every((list) => list.includes('match') && !list.includes('mismatch'));
  return { text: `${text}\n`, passed };
}

const tally = (rows: readonly { verdict: Verdict }[]) => {
  const count = (verdict: Verdict) => rows.filter((row) => row.verdict === verdict).length;
  return `${count('match')} match, ${count('mismatch')} differ, ${count('inconclusive')} inconclusive`;
};

const legs = ({ account: { position } }: Row) =>
  `${position.collateral.length} + ${position.debt.length}`;

const oldestPrice = ({ ledger, account }: Row) =>
  `${ledger.closedAt - Math.min(...account.prices.map((price) => price.observedAt))} s`;

const describe = (answer: Answer) =>
  typeof answer === 'string' ? answer : `stopped by error ${answer.stoppedBy ?? 'unknown'}`;

const table = (header: string[], rows: string[][]) =>
  [header, header.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
