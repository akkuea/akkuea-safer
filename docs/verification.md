# Verification

A health factor that is almost right is wrong: the last digits decide who gets liquidated. So Safer
is compared with the contracts themselves, on positions that somebody really holds.

## Results

Two protocols, two networks, 25 December 2026. Every comparison that could be made came out equal.

| Network | Protocol | Positions | Equal | Ledgers              |
| ------- | -------- | --------- | ----- | -------------------- |
| mainnet | XOXNO    | 20        | 20    | 66183387 to 66183407 |
| mainnet | Blend    | 2         | 2     | 66183686 to 66183687 |
| testnet | XOXNO    | 20        | 20    | 6436250 to 6436270   |
| testnet | Blend    | 20        | 20    | 6436271 to 6436273   |

- **XOXNO** publishes a health factor. Ours has to equal it in all 18 decimals.
- **Blend** publishes none. But it refuses to let out anything that would leave health under
  1.0000100, so the most that it lets out gives its arithmetic away. We predict that amount, and ask
  the pool about it and about one token unit more. For one borrower on mainnet we predicted
  5842.2920654 XLM. The pool allowed exactly that, and refused 5842.2920655.

The questions to Blend are simulations. Nothing is signed or submitted.

## What the mainnet sample covers

Half of the positions are the closest to liquidation that the tool found. The other half are the most
varied. On XOXNO that meant eight groups of assets with their own risk settings, up to five
collaterals and three debts in one account, shares of liquidity pools, tokenized bonds, gold and
bitcoin. The lowest health was 1.14.

## What it does not show

- **Much of Blend on mainnet.** Its two main pools were on ice, which means that nobody could borrow
  from them. Only two of the users who had moved anything lately still owed something, and those are
  the two in the table. Between them they cover all three assets of the largest pool, with up to three
  collaterals and two debts. Borrowers who have not moved for days are not in the sample: a server
  only remembers recent events.
- **A liquidation.** Nobody in the sample was under 1.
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
