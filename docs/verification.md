# Verification

A health factor that is almost right is wrong: the last digits decide who gets liquidated. So Safer
is compared with the contracts themselves, on positions that somebody really holds.

## Results

Every comparison came out equal. On 29 December 2026 we compared every loan with a debt that we could find
on mainnet, 37 of them.

| Date        | Network | Protocol | Loans | Equal | Ledgers              |
| ----------- | ------- | -------- | ----- | ----- | -------------------- |
| 29 December | mainnet | XOXNO    | 25    | 25    | 66254754 to 66254759 |
| 29 December | mainnet | Blend    | 12    | 12    | 66254768 to 66254776 |
| 28 December | mainnet | Blend    | 12    | 12    | 66237390 to 66237396 |
| 28 December | testnet | Blend    | 20    | 20    | 6490966 to 6490970   |
| 25 December | mainnet | XOXNO    | 20    | 20    | 66183387 to 66183407 |
| 25 December | testnet | XOXNO    | 20    | 20    | 6436250 to 6436270   |

The rows of mainnet overlap: most of those loans are the same ones, days apart.

- **XOXNO** publishes a health factor. Ours has to equal it in all 18 decimals.
- **Blend** publishes none. But it refuses to let out anything that would leave health under
  1.0000100, so the most that it lets out gives its arithmetic away. We predict that amount, and ask
  the pool about it and about one token unit more. For one borrower on mainnet we predicted
  576.7177818 USDC. The pool allowed exactly that, and refused 576.7177819.

The questions to Blend are simulations. Nothing is signed or submitted. **Ask the contract**, on the page of
any loan in the web app, does the same comparison for that loan, in about a second.

## What people owe

The same run says how much those 37 loans owe, together, so that nobody can tell whose a loan is:

| Protocol | Loans | Debt        | Share of the largest | Half of them owe less than |
| -------- | ----- | ----------- | -------------------- | -------------------------- |
| XOXNO    | 25    | $99,838     | 42.6%                | $29                        |
| Blend    | 12    | $23,825,961 | 99.7%                | $756                       |

One account owes nearly all the debt on Blend. So the total says little about how many people borrow, and
Safer is not built for that account. For Blend these are the borrowers who moved something in the last week.

## What the mainnet sample covers

The samples of 25 and 28 December were chosen to be hard. On XOXNO, half of the positions are the closest to liquidation that the tool found. The other half are
the most varied. That meant eight groups of assets with their own risk settings, up to five collaterals
and three debts in one account, shares of liquidity pools, tokenized bonds, gold and bitcoin. The lowest health was 1.14.

On Blend, they were all the borrowers we found: the 12 who still owed something among the 58 users who
had moved anything lately in the Fixed v2.1 pool. They cover its three assets, XLM, USDC and EURC, with
up to two collaterals and two debts. The lowest health was 1.18.

## The safety net

`bun run judge` opens a loan on each protocol, on testnet with free test money, and checks what we say
about safety nets: that one waits, that nobody can change it, that a stranger can send it and it only repays
the loan, that its owner can cancel it, and that it works once. On 29 December 2026 all 16 claims held, in 88
seconds. `bun run screens:live` does the same from the web app, in a real browser. These are some of the
transactions that they left on testnet:

| What happened                      | On XOXNO                                                           | On Blend                                                           |
| ---------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| A stranger sent the borrower's net | `36bf4b064528d21ca0b57cff254d688d7f52ea0294ac3e9f567fe769fc0a87b0` | `699a2514caaf0db40be5c7bbdbdf856ae8cd02b91c9073c67e7ebd5d75946782` |
| The owner cancelled one            | `7fd7216edae24dfdf590a0af844e442d2ef7094dc89bb9ab96b863a0336c29b7` | `7c675b1d21b87f5b57b86d7f60ed55b63098f7940a3404be6e9d361734efa356` |
| A net for more than was owed       | `861c700712730546c8a9d9733188f8d13a9c86eb224251e03c3a8e0aa8cfcd6e` | `f6d64231c3ca9b5c38a756ace0c66ac94e717e0946a53b9000e6af34d22b1a85` |

What nobody has tried: a net on mainnet, a fast fall with many people sending at once, and signing with the
Varial extension itself. We follow the messages in its source, and test them against a stand-in.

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
bun run judge                                     # every claim, in about 90 seconds
bun run verify --network mainnet --sample all     # every loan that we can find
```

The second also runs on GitHub, on a sample: Actions, verify, Run workflow. It never runs by itself. The reports and recordings that it
makes do not say who holds a position. Five recordings, two of them from mainnet, are fixtures of the unit
tests, so every change is checked against them offline.
