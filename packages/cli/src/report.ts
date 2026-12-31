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
import { shorten, type LedgerInfo } from '@akkuea/safer-soroban';

export interface ReportInput {
  readonly title: string;
  readonly ledger: LedgerInfo;
  readonly account: LendingAccount;
  /** What to call each token, by address. */
  readonly names: ReadonlyMap<string, string>;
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

function holdings({ ledger, account, names }: ReportInput): string {
  const { position, prices } = account;
  const row = (side: string) => (leg: Leg) => {
    const price = prices.find(({ asset }) => asset === leg.asset);
    return [
      side,
      nameOf(leg.asset, names),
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
export function limits({
  account: { position, prices },
  names,
}: Pick<ReportInput, 'account' | 'names'>): string {
  const health = healthFactor(position);
  if (health === null || health < WAD) return '';

  const lines = prices.flatMap(({ asset, usd }) => {
    const point = liquidationPoint(position, asset);
    if (point.kind !== 'price' || point.multiple > FAR) return [];
    const falls = point.multiple <= WAD;
    const change = falls ? WAD - point.multiple : point.multiple - WAD;
    const last = mulDiv(usd, point.multiple, WAD, falls ? 'up' : 'down');
    const move = `${falls ? 'falls' : 'rises'} ${formatWad(change * 100n, 1)}%`;
    return `${nameOf(asset, names)} ${move}, to $${group(formatWad(last, 4))}`;
  });
  return lines.length > 0
    ? list('Liquidation starts if one of these happens', lines)
    : 'No price on its own is close to starting a liquidation';
}

/** What would bring health back to the target. */
export function remedies({
  account: { position },
  names,
  target,
}: Omit<ReportInput, 'title' | 'ledger'>): string {
  const line = (verb: string, { asset }: Leg, amount: bigint | null) =>
    amount ? [`${verb} ${group(atLeast(amount))} ${nameOf(asset, names)}`] : [];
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

const nameOf = (asset: string, names: ReadonlyMap<string, string>) =>
  names.get(asset) ?? shorten(asset);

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
