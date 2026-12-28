# Verification

A health factor that is almost right is wrong: the last digits decide who gets liquidated. So Safer
is compared with the contracts themselves, on positions that somebody really holds.

## Results

Two protocols, two networks: XOXNO on 25 December 2026 and Blend v2.1 on 28 December. Every comparison
that could be made came out equal.

| Network | Protocol | Positions | Equal | Ledgers              |
| ------- | -------- | --------- | ----- | -------------------- |
| mainnet | XOXNO    | 20        | 20    | 66183387 to 66183407 |
| mainnet | Blend    | 12        | 12    | 66237390 to 66237396 |
| testnet | XOXNO    | 20        | 20    | 6436250 to 6436270   |
| testnet | Blend    | 20        | 20    | 6490966 to 6490970   |

- **XOXNO** publishes a health factor. Ours has to equal it in all 18 decimals.
- **Blend** publishes none. But it refuses to let out anything that would leave health under
  1.0000100, so the most that it lets out gives its arithmetic away. We predict that amount, and ask
  the pool about it and about one token unit more. For one borrower on mainnet we predicted
  576.7177818 USDC. The pool allowed exactly that, and refused 576.7177819.

The questions to Blend are simulations. Nothing is signed or submitted.

## What the mainnet sample covers

On XOXNO, half of the positions are the closest to liquidation that the tool found. The other half are
the most varied. That meant eight groups of assets with their own risk settings, up to five collaterals
and three debts in one account, shares of liquidity pools, tokenized bonds, gold and bitcoin. The lowest health was 1.14.

On Blend, they are all the borrowers we found: the 12 who still owed something among the 58 users who
had moved anything lately in the Fixed v2.1 pool. They cover its three assets, XLM, USDC and EURC, with
up to two collaterals and two debts. The lowest health was 1.18.

## What a liquidation costs

Safer also says what a liquidation would take. That is harder to compare, because the contracts only
answer about a loan that can be liquidated now, and we found none on either network.

- **Blend.** The Fixed v2.1 pool held three auctions from 20 to 28 December 2026, over the loans of two
  people. The prices of those moments are gone, so we worked health out from what the contract put up:
  just under 1 in all three, as it has to be. At that health, Safer names the share of the debt that the
  liquidator went for: 45%, 45% and 44%. All three were taken 176 or 177 ledgers later, some 15 minutes,
  for about 1% more than the debt that they paid. Price changes in those minutes are not counted.
- **XOXNO.** Nobody was liquidated in those days. The numbers come from the rules that the protocol
  publishes, the settings that its contract reports, and eight cases of its own tests. No real
  liquidation confirms them yet.

## What it does not show

- **Every borrower on Blend.** A server only remembers recent events, so borrowers who have not moved
  for days are not in the sample.
- **Blend v2.** Safer does not read it. [Why](decisions.md#9-only-blend-v21).
- **A health factor under 1.** Nobody in the sample had one.
- **Prices that the contract refuses.** None came up. Safer then gives no health factor, as the
  contract does, and only the unit tests cover it.

## How old the prices are

XOXNO averages two sources on mainnet. It reports the time of the older one, and so does Safer.

| Asset | Reflector   | RedStone, median | RedStone, longest |
| ----- | ----------- | ---------------- | ----------------- |
| XLM   | every 5 min | 8 min            | 10 min            |
| USDC  | every 5 min | 5 min            | 5 min             |
| BTC   | every 5 min | 3 min            | 24 min            |
| EURC  | every 5 min | 1 h              | 12 h              |

These come from the last 20 intervals of Reflector and the last 9 of RedStone, so they describe a
few days and not a rule. From Reflector XOXNO takes the average of the last three prices, which is why an
XLM price showed an age of 11 to 15 minutes. **In a fast fall, the health factor that the contract
uses, and that Safer shows, lags the market by minutes.**

## Repeat it

```bash
bun run verify --network mainnet
```

Or on GitHub: Actions, verify, Run workflow. It never runs by itself. The reports and recordings that it
makes do not say who holds a position. Five recordings, two of them from mainnet, are fixtures of the unit
tests, so every change is checked against them offline.
