---
title: 'A year of real prices'
sidebarTitle: 'Backtest'
description: 'What a safety net would have done for 333 made-up loans at the real prices of XLM in 2026, how often somebody has to look, and what those numbers do not prove.'
---

Nobody has used a safety net on a real loan yet. So we asked what it would have done, with loans that we made up and
prices that were real: what XLM was worth on Stellar every 15 minutes, from 4 January to 30 December 2026. It was a
bad year to borrow against it. The price went from $0.22 to $0.11, with a high of $0.29 and a low of $0.10.

We opened one loan a day, 333 in all. Each holds XLM, owes dollars, and has a safety net that repays a quarter of the
debt. We followed each one for 28 days, which is as long as the web app lets a safety net last.

| Health at the start | Limit | Could be liquidated | With the net | Its money was used | If that money had repaid on the first day |
| ------------------- | ----- | ------------------- | ------------ | ------------------ | ----------------------------------------- |
| 1.10                | 1.05  | 224                 | 28           | 279                | 28                                        |
| 1.20                | 1.05  | 134                 | 13           | 177                | 8                                         |
| 1.20                | 1.10  | 134                 | 8            | 232                | 8                                         |
| 1.30                | 1.05  | 82                  | 1            | 115                | 0                                         |
| 1.30                | 1.10  | 82                  | **0**        | 149                | 0                                         |
| 1.50                | 1.05  | 21                  | 2            | 35                 | 0                                         |
| 1.50                | 1.10  | 21                  | **0**        | 59                 | 0                                         |

Each number is how many of the 333.

## When somebody looks only now and then

The table above has somebody looking every 15 minutes. These are the loans that are lost when they look less often. It
depends on the hour at which they begin, so there is a fewest and a most.

| Health at the start | Limit | Every 15 minutes | Every 6 hours | Every 12 hours | Once a day |
| ------------------- | ----- | ---------------- | ------------- | -------------- | ---------- |
| 1.10                | 1.05  | 28               | 30 to 33      | 38 to 47       | 54 to 73   |
| 1.20                | 1.05  | 13               | 18 to 26      | 23 to 45       | 30 to 68   |
| 1.20                | 1.10  | 8                | 8             | 8 to 14        | 8 to 25    |
| 1.30                | 1.05  | 1                | 5 to 9        | 13 to 26       | 20 to 40   |
| 1.30                | 1.10  | 0                | 0             | 0 to 2         | 0 to 10    |
| 1.50                | 1.05  | 2                | 4 to 13       | 9 to 16        | 12 to 20   |
| 1.50                | 1.10  | 0                | 0 to 1        | 0 to 9         | 2 to 17    |

## How often XLM fell

The web app compares the room of a loan with this. For each day of the year, we looked at the lowest price of the days that followed:

| XLM fell by | Within a week, from 353 days | Within four weeks, from 332 days |
| ----------- | ---------------------------- | -------------------------------- |
| 5%          | 221                          | 272                              |
| 10%         | 89                           | 215                              |
| 15%         | 32                           | 150                              |
| 20%         | 13                           | 112                              |
| 30%         | 0                            | 35                               |
| 40%         | 0                            | 2                                |

Days that follow each other share most of their prices, so these are not separate events. One bad week counts from each day before it.

## What it says

- **A safety net stopped most of them, and not all.** From a health of 1.30, with a limit of 1.10, it stopped all 82.
  From 1.20 it stopped 126 of 134. In the other 8, a quarter of the debt was not enough.
- **A limit of 1.05 is too close.** Twice, a loan that began at 1.50 fell through it before the payment arrived.
- **Nobody has to look all the time, with enough room.** With a limit of 1.10, looking every 6 hours lost one loan more at most. With 1.05, up to 13 more.
- **Repaying on the first day is just as safe, or safer.** The last column says so. What a safety net changes is that the
  money stays with you until it is needed. From 1.30, in 184 of the 333 it was never needed.

## What it does not say

- **These loans are not people.** Two that begin a day apart live through nearly the same prices, so they are not 333
  separate proofs.
- **Whoever watches never failed, and the money was always there.** In real life, those are the two things that [can fail](./risks.md).
- **It pays late on purpose.** It sees a price and pays at the next one, 15 minutes after, and a loan below 1 in
  between counts as lost. A price that fell and came back within 15 minutes does not show.
- **These are prices of trades on Stellar.** The protocols use [oracles](./verification.md#how-old-the-prices-are), which
  follow the whole market and lag it by some minutes.
- **It leaves out interest**, which is small in 28 days.
- **It is one year of one asset.** Next year can be different.

## Repeat it

```bash
bun run backtest
```

It needs no network, and takes some seconds. [The prices](https://github.com/akkuea/akkuea-safer/blob/main/packages/verify/data/xlm.json) are in the repository.
[`prices.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/verify/src/prices.ts) asked a public Horizon server for them: the average of the trades of
XLM for USDC in every quarter of an hour. [`backtest.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/verify/src/backtest.ts) follows the loans.
