---
title: 'Verification'
description: 'The results of comparing Safer with the contracts on every loan that we found, the transactions of the safety net on testnet, the addresses it calls, and what is not covered.'
---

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
Safer is not built for that account.

XOXNO numbers its accounts, so those are all of them. Blend keeps no list, so its 12 are the borrowers who used
the pool in the last seven days. They owe 99.6% of the $23,916,348 that the pool was owed in that minute. The
rest, about $90,000, is owed by people who had not touched their loans for a week. They are probably more than 12, and
we did not read their loans.

## Who could use a safety net today

A safety net pays from the wallet of the borrower. So we looked in those 37 wallets for what each loan owes,
and for what it holds as collateral, and asked the contract on mainnet whether it would take that. These are the
loans whose health it would lift by a tenth or more:

| Protocol | Loans | By repaying | By adding collateral | By one or the other |
| -------- | ----- | ----------- | -------------------- | ------------------- |
| XOXNO    | 25    | 8           | 3                    | 8                   |
| Blend    | 12    | 2           | 2                    | 3                   |

So for 10 of 37 it would work today, and the others would have to set money aside first. Most of those 10 are far
from liquidation, with a health of 2 or more, so this says who could use one and not who needs it. We thought of a safety
net that adds collateral too. It would help one more loan of the 37, so we left it out.

These are simulations, on 29 December 2026: nothing was signed or sent. We publish no list of the loans.

## What the mainnet sample covers

The samples of 25 and 28 December were chosen to be hard. On XOXNO, half of the positions are the closest to liquidation that the tool found. The other half are
the most varied. That meant eight groups of assets with their own risk settings, up to five collaterals
and three debts in one account, shares of liquidity pools, tokenized bonds, gold and bitcoin. The lowest health was 1.14.

On Blend, they were all the borrowers we found: the 12 who still owed something among the 58 users who
had moved anything lately in the Fixed v2.1 pool. They cover its three assets, XLM, USDC and EURC, with
up to two collaterals and two debts. The lowest health was 1.18.

## The safety net

`bun run judge` opens two equal loans on each protocol, on testnet with free test money, and signs a safety
net for one of them. Then it checks what we say:

- it waits while the loan is healthy, and expires;
- Stellar refuses a copy with another amount, another loan or another borrower, and the same signature on a payment
  to a thief or on a withdrawal of the collateral;
- when both loans fall, two watchers, each with an account of its own, send it at the same time and it pays once, and the other loan stays down;
- nobody can use it again, and its owner can cancel one.

On Blend it also lets a loan fall below 1, by interest alone, opens its liquidation, and has the safety net call
that off. On 29 December 2026 all of this held, in 294 seconds, and also in two more runs at the same time. Since the 30th it also has the borrower sign two amounts and spend half of the money, on both protocols, and the smaller amount goes. `bun run screens:live` does the same from the web
app, in a real browser. The run left these on testnet:

| What happened                         | On XOXNO                                                           | On Blend                                                           |
| ------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| The owner made health fall            | `693ac7f5ad7b5260d43196093d437d5e3f30be7cae4c3474aa8f95a478cb836e` | `3a0fbe70e697e80301668e00e13d2d52521a15f718e0927f1bebb2341f2cb141` |
| A stranger sent the net               | `d3a6df72d58f7bc1fb0445a05b0d37943fcfd79f74aeeac420987c574c7a928c` | `00baab5a207fcf427ad3d5c6a68366515f877fb7bb689a3a3179e7c37fa7bca6` |
| The other loan fell, and stayed down  | `1675090d2efa1dfa94ba9ee825fe8a94e6bcc4c3443da91b295210b27fc829d9` | `51dda24af916a0ffae0772a9c09864cbcbf1738ac430e3026e38142da68a6bc6` |
| The owner cancelled one               | `2fb77c8e51659214af981922b90596b0213fa32ba1cde3a15d27191cadc8b3ea` | `e6a977f3ea5b930b01776acbe0be009f5dd866163afb9a305d14d90b4680dc2b` |
| A net for more than was owed, earlier | `861c700712730546c8a9d9733188f8d13a9c86eb224251e03c3a8e0aa8cfcd6e` | `f6d64231c3ca9b5c38a756ace0c66ac94e717e0946a53b9000e6af34d22b1a85` |

And the liquidation on Blend: opened in `559b09db739cd88510b07145da2cd81e3bebafce360c78cd9dfc007571ec040c`, and
called off in `14429924d63670a33ea7cf11a77450034140959bec6118d6bdab42606f932efc`, with health going from 0.999999
to 1.1539.

The loans fall because collateral is taken out or because of interest. Nobody can move a price on testnet, so a
fast fall of the market is not tried.

What nobody has tried: a net on mainnet, many people sending at once, and signing with the
Varial extension itself. We follow the messages in its source, and test them against a stand-in.

## The alerts

`bun run verify:alerts` opens a loan on testnet, and gives [the command](./watching.md#alerts) an address at ntfy that it makes up. Then
it reads what arrived there, as the phone of that person would.

[A run on GitHub](https://github.com/akkuea/akkuea-safer/actions/runs/53030240878), of 31 December 2026, did it on both protocols. Four messages arrived each time: what would fix the
loan, that the watching began, that health was close to the limit, and what the net paid, after health fell to 1.0999 on XOXNO and to 1.0450 on
Blend. The same command also read a loan on mainnet there, and sent nothing about it.

With the real Telegram, on 31 December 2026, a person ran `bun run try:alerts` on XOXNO, and its three messages arrived in
their private chat: the start, health at 1.3002 near the limit, and the payment, which took health from 1.0999 to 1.4666.
An alert about a loan on mainnet with low health arrived there too. Blend was not tried with Telegram. Discord and Slack are not tried. The messages follow what each one documents, and unit tests compare them with that.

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
- **Blend v2.** Safer does not read it. [Why](./decisions.md#9-only-the-newest-version-of-blend).
- **A health factor under 1.** Nobody in the sample had one.
- **Prices that the contract refuses.** None came up. Safer then gives no health factor, as the
  contract does, and only the unit tests cover it.

## The contracts that it uses

These belong to XOXNO and Blend, not to us. Safer reads all four, and pays only into the ones on testnet.

| Contract               | Network | Address                                                                                                                                                                 |
| ---------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| XOXNO, controller      | mainnet | [`CAUCMIN5KSXEVZ7NMXR3LZATGD5EFIEUI5XWTFLYRO2R5OTXI22WE5JX`](https://stellar.expert/explorer/public/contract/CAUCMIN5KSXEVZ7NMXR3LZATGD5EFIEUI5XWTFLYRO2R5OTXI22WE5JX)  |
| Blend, Fixed v2.1 pool | mainnet | [`CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO`](https://stellar.expert/explorer/public/contract/CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO)  |
| XOXNO, controller      | testnet | [`CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3`](https://stellar.expert/explorer/testnet/contract/CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3) |
| Blend, v2.1 pool       | testnet | [`CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q`](https://stellar.expert/explorer/testnet/contract/CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q) |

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

## Mistakes made on purpose

A test that passes says little if it would also pass with the code broken. So `bun run mutants` breaks it: it makes
one small mistake at a time in the eleven files that decide how much is owed, how much is paid, to whom and when, and
runs the tests each time. A `<` becomes a `<=`, an amount rounds the other way, a check goes away.

The first time, on 30 December 2026, the tests noticed 252 of 317. Most of the rest were edges that nobody had
tried: a health of exactly 1, the last unit of a debt, a net with two faults at once. We wrote tests for them, and took
out checks that did nothing. The code has grown since, and the tests with it. Now they notice **452 of 460**, and the other 8 change nothing that anybody could see:

| Where                 | The mistake                                        | Why no test can notice it                                            |
| --------------------- | -------------------------------------------------- | -------------------------------------------------------------------- |
| `core/fixed.ts`, 1    | Treats equal scales as a conversion                | It divides by 1                                                      |
| `core/fixed.ts`, 2    | Takes the sign off zero                            | There is no sign on it                                               |
| `core/remedy.ts`, 1   | Counts a shortfall of zero as one                  | It is still zero                                                     |
| `core/scenario.ts`, 1 | Lets through a price that moves nothing            | Such a loan would be past liquidation, and that was looked at before |
| `actions/net.ts`, 1   | Lets through an amount or an asset of a wrong kind | The next check compares both with the payment, and refuses it        |
| `actions/net.ts`, 1   | Another last ledger for a net that names none      | Nobody could have signed that one, and it was refused before         |
| `actions/watch.ts`, 1 | Another first value for something not yet known    | It is set before anybody reads it                                    |

This covers the code that decides, and not the web app or what talks to the network. The count can be read in [a run on GitHub](https://github.com/akkuea/akkuea-safer/actions/runs/52796676837), of 30 December 2026.

## Repeat it

```bash
bun run judge                                     # 25 claims, in about five minutes
bun run evidence                                  # the rescues in the README, without a network
bun run mutants                                   # 460 mistakes made on purpose, in about four minutes
bun run backtest                                  # a year of real prices, without a network
bun run verify:alerts                             # does an alert arrive? In about a minute
bun run verify --network mainnet --sample all     # every loan that we can find
```

The last one also runs on GitHub, on a sample: Actions, verify, Run workflow. It never runs by itself. The reports and recordings that it
makes do not say who holds a position. Five recordings, two of them from mainnet, are fixtures of the unit
tests, so every change is checked against them offline.
