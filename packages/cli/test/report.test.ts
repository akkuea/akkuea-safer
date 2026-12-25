import { expect, test } from 'bun:test';
import { createPosition, parseWad, type LendingAccount } from '@akkuea/safer-core';
import { renderReport } from '../src/report.ts';

const wad = parseWad;
const NOW = Date.UTC(2026, 0, 2, 3, 4) / 1000;

const account = (overrides: Partial<LendingAccount> = {}): LendingAccount => ({
  position: createPosition({
    collateral: [
      { market: 'x', asset: 'XLM', amount: wad('5000'), value: wad('1000'), weighted: wad('750') },
    ],
    debt: [
      { market: 'u', asset: 'USDC', amount: wad('600'), value: wad('600'), weighted: wad('600') },
    ],
  }),
  prices: [
    { asset: 'XLM', usd: wad('0.2'), observedAt: NOW - 45 },
    { asset: 'USDC', usd: wad('1'), observedAt: NOW - 3 * 3600 },
  ],
  ...overrides,
});
const symbolsOf = (xlm: string) =>
  new Map([
    ['XLM', xlm],
    ['USDC', 'USDC'],
  ]);
const render = (value: LendingAccount, symbols = symbolsOf('native')) =>
  renderReport({
    title: 'XOXNO account 7 on testnet',
    ledger: { sequence: 100, closedAt: NOW },
    account: value,
    symbols,
    target: wad('1.5'),
  });

test('shows the position, its limits and the ways back', () => {
  expect(render(account({ reportedHealth: wad('1.25') }))).toMatchInlineSnapshot(`
    "XOXNO account 7 on testnet
    Ledger 100, 2026-01-02 03:04 UTC

    Health 1.2500, same as the protocol

                Asset      Amount      Value  Counts as    Price  Price age
    Collateral  XLM    5,000.0000  $1,000.00    $750.00  $0.2000       45 s
    Debt        USDC     600.0000    $600.00    $600.00  $1.0000        3 h

    Liquidation starts if one of these happens
      XLM falls 20.0%, to $0.1600
      USDC rises 25.0%, to $1.2500

    Any one of these brings health to 1.50
      repay 100.0000 USDC
      add 1,000.0000 XLM
    "
  `);
});

test('warns when the protocol disagrees', () => {
  expect(render(account({ reportedHealth: wad('1.2') }))).toContain(
    'Health 1.2500. The protocol says 1.2000: do not rely on either',
  );
});

test('says when a position can be liquidated', () => {
  const { position } = account();
  const underwater = createPosition({
    collateral: position.collateral,
    debt: position.debt.map((leg) => ({ ...leg, weighted: wad('1000') })),
  });
  expect(render(account({ position: underwater }))).toContain(
    'Health 0.7500, can be liquidated now',
  );
});

test('handles accounts with nothing to lose', () => {
  const { position } = account();
  const noDebt = createPosition({ collateral: position.collateral, debt: [] });
  expect(render(account({ position: noDebt }))).toContain('Health has no limit: there is no debt');
  const empty = createPosition({ collateral: [], debt: [] });
  expect(render({ position: empty, prices: [] })).toEndWith('No collateral and no debt.\n');
});

test('leaves out prices that are nowhere near a liquidation', () => {
  const { position } = account();
  const tiny = createPosition({
    collateral: position.collateral.map((leg) => ({ ...leg, asset: 'USDC' })),
    debt: position.debt.map((leg) => ({ ...leg, weighted: wad('1') })),
  });
  expect(render(account({ position: tiny }))).toContain(
    'No price on its own is close to starting a liquidation',
  );
});

test('does not print a symbol that could control the terminal', () => {
  const text = render(account(), symbolsOf('\u001b[2JXLM'));
  expect(text).not.toContain('\u001b');
  expect(text).toContain('Collateral  XLM…XLM');
});

test('rounds the advice up, so that following it is enough', () => {
  const { position } = account();
  const odd = createPosition({
    collateral: position.collateral,
    debt: position.debt.map((leg) => ({ ...leg, weighted: wad('700') })),
  });
  // 171.428571... of the 600 that count as 700.
  expect(render(account({ position: odd }))).toContain('repay 171.4286 USDC');
});
