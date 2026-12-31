---
title: 'What a liquidation costs'
description: "How Safer works out what a borrower would lose in a liquidation, by XOXNO's bonus curve and by Blend's 400-ledger auction, with an example of each and what is left out."
---

In a liquidation somebody pays part of a debt and takes collateral worth more. What the borrower loses is the difference.
Safer shows the **largest** liquidation that the contract would accept, at the price where it could start, because that is
what a liquidator wants too. [Why](./decisions.md#10-what-a-liquidation-costs-is-the-worst-that-the-rules-allow).

## On XOXNO

It is one transaction. The code is `largestLiquidation` in [`xoxno/src/liquidation.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/xoxno/src/liquidation.ts).

1. The **bonus** starts as the average of what each collateral pays, by value. It grows as health falls below a target,
   and never so much that it would leave the loan worse.
2. The **repayment** is the one that brings health back to the target of the spoke.
3. If less than $5 of debt would be left, all of it is repaid.

The target, the health at which the bonus stops growing and the growth are settings of each spoke. Safer reads them from
`get_spoke`.

**Example.** $1,000 of collateral counts as $780, and $780 is owed, so health is exactly 1. The base bonus is 9%, the target
is 1.15, the bonus grows down to a health of 0.9, and the growth is 15%. The bonus is 10.73%. Somebody repays $408.65 and
takes $452.50, so the borrower loses $43.84. The numbers are in
[`liquidation.test.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/xoxno/test/liquidation.test.ts).

## On Blend v2.1

It is an auction. The code is `auction` and `costliestAuction` in
[`blend/src/liquidation.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/blend/src/liquidation.ts), which follow the pool's own
[`user_liquidation_auction.rs`](https://github.com/blend-capital/blend-contracts-v2/blob/main/pool/src/auctions/user_liquidation_auction.rs).

1. A liquidator picks a share of the debt. The pool accepts it if health would end between 1.03 and 1.15, or if it
   closes a whole loan that less would not save.
2. The lot is collateral worth that debt plus half of the margin that the factors of the assets leave.
3. For 200 ledgers, the collateral on offer grows from nothing to all of the lot. For 200 more, the debt to pay for it
   shrinks to nothing. A ledger is about five seconds, so each half takes about 17 minutes.

So the cost depends on when somebody takes it. Safer shows two figures: when it first pays a liquidator 1%, and at 200
ledgers. The 1% is what [three real auctions](./verification.md#what-a-liquidation-costs) settled for.

**Example.** $1,000 of collateral counts at 75%, and $712.50 is owed in an asset with a factor of 0.95, so health is exactly 1. The
costliest auction is over 44% of the debt: $313.50, for $358.56 of collateral. Taken after 177 ledgers it costs the borrower
$3.83. Taken after 200 it costs $45.06.

## What is left out

- Price moves while an auction is open, and network fees.
- On XOXNO, collateral that can only be split in whole units, and accounts whose collateral cannot be seized now.
- More than one liquidation in a row.

XOXNO's figures follow its published rules and match eight cases of its own tests. No real liquidation there confirms them
yet. [What we compared](./verification.md#what-a-liquidation-costs).
