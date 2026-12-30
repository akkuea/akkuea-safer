# Would it have helped?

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

## What it says

- **A safety net stopped most of them, and not all.** From a health of 1.30, with a limit of 1.10, it stopped all 82.
  From 1.20 it stopped 126 of 134. In the other 8, a quarter of the debt was not enough.
- **A limit of 1.05 is too close.** Twice, a loan that began at 1.50 fell through it before the payment arrived.
- **Repaying on the first day is just as safe, or safer.** The last column says so. What a safety net changes is that the
  money stays with you until it is needed. From 1.30, in 184 of the 333 it was never needed.

## What it does not say

- **These loans are not people.** Two that begin a day apart live through nearly the same prices, so they are not 333
  separate proofs.
- **Somebody was always watching, and the money was always there.** In real life, those are the two things that
  [can fail](risks.md).
- **It pays late on purpose.** It sees a price and pays at the next one, 15 minutes after, and a loan below 1 in
  between counts as lost. A price that fell and came back within 15 minutes does not show.
- **These are prices of trades on Stellar.** The protocols use [oracles](verification.md#how-old-the-prices-are), which
  follow the whole market and lag it by some minutes.
- **It leaves out interest**, which is small in 28 days.
- **It is one year of one asset.** Next year can be different.

## Repeat it

```bash
bun run backtest
```

It needs no network, and takes a second. [The prices](../packages/verify/data/xlm.json) are in the repository.
[`prices.ts`](../packages/verify/src/prices.ts) asked a public Horizon server for them: the average of the trades of
XLM for USDC in every quarter of an hour. [`backtest.ts`](../packages/verify/src/backtest.ts) follows the loans.
