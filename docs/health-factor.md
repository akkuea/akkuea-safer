---
title: 'How health is computed'
description: 'The formulas and the rounding behind every number of Safer, step by step, for XOXNO and Blend v2.1, with a worked example, the distance to liquidation and what would fix a loan.'
---

A health factor that is almost right is wrong, because the last digits decide who can be liquidated. So Safer repeats the
arithmetic of each contract, with whole numbers, in the same order and with the same rounding.

Two steps are the same for both protocols:

```text
health = sum(weighted collateral) / sum(weighted debt)      rounded down, 18 decimals
liquidation can start when health < 1
```

What changes is how each leg gets its weighted value. Collateral always rounds down and debt up, against the borrower, as
the contracts do.

## On XOXNO

The code is `toLendingAccount` in [`xoxno/src/account.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/xoxno/src/account.ts).

| Step                | Collateral                                     | Debt                                |
| ------------------- | ---------------------------------------------- | ----------------------------------- |
| Balance to amount   | `scaled × supply_index / 10^27`, down          | `scaled × borrow_index / 10^27`, up |
| 27 decimals to 18   | Down                                           | Up                                  |
| Amount to dollars   | `amount × price / 10^18`, down                 | `amount × price / 10^18`, up        |
| Dollars to weighted | `value × liquidation_threshold / 10,000`, down | The value itself                    |

- `scaled`, the threshold and the indexes come from `get_account_positions` and `get_market_indexes_detailed` of the
  controller.
- XOXNO publishes the result as `get_health_factor`. Safer shows both, and warns when they differ.
- When the controller marks a price as not valid, there is no health factor. Safer shows the amounts and says so.

## On Blend v2.1

The code is `toLendingAccount` in [`blend/src/account.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/blend/src/account.ts). It follows
`calculate_from_positions` in Blend's
[`health_factor.rs`](https://github.com/blend-capital/blend-contracts-v2/blob/main/pool/src/pool/health_factor.rs).

| Step              | Collateral                           | Debt                               |
| ----------------- | ------------------------------------ | ---------------------------------- |
| Shares to tokens  | `shares × b_rate / 10^12`, down      | `shares × d_rate / 10^12`, up      |
| Tokens that count | `tokens × c_factor / 10^7`, down     | `tokens × 10^7 / l_factor`, up     |
| Tokens to dollars | `price × tokens / 10^decimals`, down | `price × tokens / 10^decimals`, up |

- Blend publishes no health factor. So Safer predicts the most that a loan can still take out, and asks the pool about
  that amount and about one unit more. [How that proves the arithmetic](./verification.md#results).
- The pool refuses a price that is more than a day old, and so does Safer.
- What somebody supplied without enabling it as collateral does not count.

## An example

A loan holds 5,000 XLM at $0.20, and the protocol counts 75% of that. It owes 600 USDC at $1.

| Question                          | Answer                                    |
| --------------------------------- | ----------------------------------------- |
| Weighted collateral               | 5,000 × 0.20 × 0.75 = 750                 |
| Weighted debt                     | 600                                       |
| Health                            | 750 / 600 = 1.25                          |
| How far can XLM fall?             | 20%: at 0.8 of today's price, health is 1 |
| How far can USDC rise?            | 25%                                       |
| What to repay for a health of 1.5 | 100 USDC, because 750 / 500 = 1.5         |
| Or how much XLM to add            | 1,000 XLM, because 900 / 600 = 1.5        |

This is the example of the [README of core](https://github.com/akkuea/akkuea-safer/blob/main/packages/core/README.md), as code.

## How far a price can move

If only the price of one asset moves, and `m` is its new price as a multiple of today's:

```text
m × C + otherCollateral = m × D + otherDebt
m = (otherDebt - otherCollateral) / (C - D)
```

`C` and `D` are the weighted collateral and debt in that asset. If `C` is larger, the danger is that the price falls. If
`D` is larger, that it rises. If no positive `m` solves it, no price of that asset alone can end the loan. The result
rounds toward today's price, so the price that Safer names is still safe. The code is `liquidationPoint` in
[`scenario.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/core/src/scenario.ts).

## What would fix it

With `T` the health to reach, and `missing = T × weighted debt - weighted collateral`:

```text
repay = missing × amount owed / (T × weighted debt of that leg)      rounded up
add   = missing × amount held / weighted collateral of that leg      rounded up
```

Both assume today's prices. When all of a debt is not enough, there is no answer for that leg. The code is `repayToReach`
and `depositToReach` in [`remedy.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/core/src/remedy.ts).

## Every amount and price is from one ledger

Interest and prices change with each ledger. A read that mixes two of them describes a loan that never existed.
[`snapshot`](https://github.com/akkuea/akkuea-safer/blob/main/packages/soroban/src/snapshot.ts) refuses any answer from another ledger, and starts over when a new one
closes in the middle. It tries eight times before it gives up.

![Safer reads a loan at ledger 100. Halfway, the first server fails, and the second answers the same question. Its answer is also about ledger 100, so it counts. An answer about ledger 101 would make the read start over.](./diagrams/ledger-light.svg)

## What can still be wrong

The number is the contract's, and the contract's prices lag the market by minutes.
[How old they are](./verification.md#how-old-the-prices-are).
