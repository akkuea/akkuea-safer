import {
  depositToReach,
  formatWad,
  healthFactor,
  liquidationPoint,
  mulDiv,
  repayToReach,
  rescale,
  WAD,
  type LendingAccount,
  type Leg,
} from '@akkuea/safer-core';
import type { LedgerInfo } from '@akkuea/safer-soroban';

export interface ReportInput {
  readonly title: string;
  readonly ledger: LedgerInfo;
  readonly account: LendingAccount;
  /** Token symbols by contract address. */
  readonly symbols: ReadonlyMap<string, string>;
  /** The health factor to suggest a way back to. */
  readonly target: bigint;
}

/** Renders one account as text for a terminal. */
export function renderReport({ title, ledger, account, symbols, target }: ReportInput): string {
  const { position, prices } = account;
  const when = new Date(ledger.closedAt * 1000).toISOString().slice(0, 16).replace('T', ' ');
  const heading = `${title}\nLedger ${ledger.sequence}, ${when} UTC`;
  if (position.collateral.length + position.debt.length === 0) {
    return `${heading}\n\nNo collateral and no debt.\n`;
  }

  const name = (asset: string) => symbols.get(asset) ?? `${asset.slice(0, 4)}…${asset.slice(-4)}`;
  const priceOf = new Map(prices.map((price) => [price.asset, price]));

  const row = (side: string) => (leg: Leg) => {
    const price = priceOf.get(leg.asset);
    return [
      side,
      name(leg.asset),
      group(formatWad(leg.amount, 4)),
      `$${group(formatWad(leg.value))}`,
      `$${group(formatWad(leg.weighted))}`,
      price ? `$${formatWad(price.usd, 4)}` : '',
      price ? formatAge(ledger.closedAt - price.observedAt) : '',
    ];
  };
  const holdings = table([
    ['', 'Asset', 'Amount', 'Value', 'Counts as', 'Price', 'Price age'],
    ...position.collateral.map(row('Collateral')),
    ...position.debt.map(row('Debt')),
  ]);

  const limits = [...priceOf.values()].flatMap(({ asset, usd }) => {
    const point = liquidationPoint(position, asset);
    if (point.kind !== 'price') return [];
    const falls = point.multiple <= WAD;
    const move = falls ? WAD - point.multiple : point.multiple - WAD;
    const limit = mulDiv(usd, point.multiple, WAD, falls ? 'up' : 'down');
    return `${name(asset)} ${falls ? 'falls' : 'rises'} ${formatWad(move * 100n, 1)}%, to $${formatWad(limit, 4)}`;
  });

  const remedies = [
    ...position.debt.map((leg) => ({
      verb: 'repay',
      leg,
      amount: repayToReach(position, leg.market, target),
    })),
    ...position.collateral.map((leg) => ({
      verb: 'add',
      leg,
      amount: depositToReach(position, leg.market, target),
    })),
  ].flatMap(({ verb, leg, amount }) =>
    amount ? [`${verb} ${group(atLeast(amount))} ${name(leg.asset)}`] : [],
  );

  return [
    heading,
    `Health ${describeHealth(account)}`,
    holdings,
    ...(limits.length > 0 ? [section('Liquidation starts if one of these happens', limits)] : []),
    ...(remedies.length > 0
      ? [section(`Any one of these brings health to ${formatWad(target)}`, remedies)]
      : []),
  ]
    .join('\n\n')
    .concat('\n');
}

function describeHealth({ position, reportedHealth }: LendingAccount): string {
  const health = healthFactor(position);
  if (health === null) return 'has no limit: there is no debt';
  const shown = formatWad(health, 4);
  const state = health < WAD ? ', can be liquidated now' : '';
  if (reportedHealth === undefined) return `${shown}${state}`;
  if (reportedHealth === health) return `${shown}${state}, same as the protocol`;
  const theirs = reportedHealth === null ? 'no debt' : formatWad(reportedHealth, 4);
  return `${shown}${state}. The protocol says ${theirs}: do not rely on either`;
}

const section = (title: string, lines: string[]) =>
  [title, ...lines.map((line) => `  ${line}`)].join('\n');

/** 1234567.8901 to 1,234,567.8901 */
const group = (decimal: string) => decimal.replace(/(?<!\..*)\B(?=(\d{3})+(?!\d))/g, ',');

/** Four decimals, never less than `amount`, so that following the advice is always enough. */
const atLeast = (amount: bigint) =>
  formatWad(rescale(rescale(amount, 18, 4, 'up'), 4, 18, 'up'), 4);

function formatAge(seconds: number): string {
  if (seconds < 120) return `${Math.max(0, seconds)} s`;
  if (seconds < 7200) return `${Math.floor(seconds / 60)} min`;
  return `${Math.floor(seconds / 3600)} h`;
}

/** Text columns to the left, figures to the right. */
function table(rows: string[][]): string {
  const widths = (rows[0] ?? []).map((_, column) =>
    Math.max(...rows.map((cells) => (cells[column] ?? '').length)),
  );
  return rows
    .map((cells) =>
      cells
        .map((cell, column) => {
          const width = widths[column] ?? 0;
          return column < 2 ? cell.padEnd(width) : cell.padStart(width);
        })
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}
