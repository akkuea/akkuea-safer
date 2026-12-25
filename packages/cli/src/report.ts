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
  /** What each token contract calls itself, by address. */
  readonly symbols: ReadonlyMap<string, string>;
  /** The health factor to suggest a way back to. */
  readonly target: bigint;
}

/** Past this many times today's price, a rise is not a warning worth reading. */
const FAR = 10n * WAD;

/** Renders one account as text for a terminal. */
export function renderReport(input: ReportInput): string {
  const { title, ledger, account } = input;
  const when = new Date(ledger.closedAt * 1000).toISOString().slice(0, 16).replace('T', ' ');
  const { collateral, debt } = account.position;
  const sections =
    collateral.length + debt.length === 0
      ? ['No collateral and no debt.']
      : [`Health ${describeHealth(account)}`, holdings(input), limits(input), remedies(input)];
  const heading = `${title}\nLedger ${ledger.sequence}, ${when} UTC`;
  return `${[heading, ...sections.filter((text) => text !== '')].join('\n\n')}\n`;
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

function holdings({ ledger, account, symbols }: ReportInput): string {
  const { position, prices } = account;
  const row = (side: string) => (leg: Leg) => {
    const price = prices.find(({ asset }) => asset === leg.asset);
    return [
      side,
      nameOf(leg.asset, symbols),
      group(formatWad(leg.amount, 4)),
      `$${group(formatWad(leg.value))}`,
      `$${group(formatWad(leg.weighted))}`,
      price ? `$${group(formatWad(price.usd, 4))}` : '',
      price ? formatAge(ledger.closedAt - price.observedAt) : '',
    ];
  };
  return table([
    ['', 'Asset', 'Amount', 'Value', 'Counts as', 'Price', 'Price age'],
    ...position.collateral.map(row('Collateral')),
    ...position.debt.map(row('Debt')),
  ]);
}

/** The price of each asset at which liquidation starts, while every other price stays. */
function limits({ account: { position, prices }, symbols }: ReportInput): string {
  const health = healthFactor(position);
  if (health === null || health < WAD) return '';

  const lines = prices.flatMap(({ asset, usd }) => {
    const point = liquidationPoint(position, asset);
    if (point.kind !== 'price' || point.multiple > FAR) return [];
    const falls = point.multiple <= WAD;
    const change = falls ? WAD - point.multiple : point.multiple - WAD;
    const last = mulDiv(usd, point.multiple, WAD, falls ? 'up' : 'down');
    const move = `${falls ? 'falls' : 'rises'} ${formatWad(change * 100n, 1)}%`;
    return `${nameOf(asset, symbols)} ${move}, to $${group(formatWad(last, 4))}`;
  });
  return lines.length > 0
    ? list('Liquidation starts if one of these happens', lines)
    : 'No price on its own is close to starting a liquidation';
}

function remedies({ account: { position }, symbols, target }: ReportInput): string {
  const line = (verb: string, { asset }: Leg, amount: bigint | null) =>
    amount ? [`${verb} ${group(atLeast(amount))} ${nameOf(asset, symbols)}`] : [];
  const lines = [
    ...position.debt.flatMap((leg) =>
      line('repay', leg, repayToReach(position, leg.market, target)),
    ),
    ...position.collateral.flatMap((leg) =>
      line('add', leg, depositToReach(position, leg.market, target)),
    ),
  ];
  return lines.length > 0
    ? list(`Any one of these brings health to ${formatWad(target)}`, lines)
    : '';
}

function nameOf(asset: string, symbols: ReadonlyMap<string, string>): string {
  const symbol = symbols.get(asset) ?? '';
  // The contract of the network's own token calls itself this.
  if (symbol === 'native') return 'XLM';
  // Anyone can deploy a token, so its symbol must not reach the terminal unless it is plain text.
  return /^[A-Za-z0-9]{1,12}$/.test(symbol) ? symbol : `${asset.slice(0, 4)}…${asset.slice(-4)}`;
}

const list = (title: string, lines: string[]) =>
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
