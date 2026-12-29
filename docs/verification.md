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
Safer is not built for that account.

XOXNO numbers its accounts, so those are all of them. Blend keeps no list, so its 12 are the borrowers who used
the pool in the last seven days. They owe 99.6% of the $23,916,348 that the pool was owed in that minute. The
rest, about $90,000, is owed by people who had not touched their loans for a week, and we did not read those.

## Who could use a safety net today

A safety net pays from the wallet of the borrower. So we looked in those 37 wallets for what each loan owes,
and for what it holds as collateral, and asked the contract on mainnet whether it would take that. These are the
loans whose health it would lift by a tenth or more:

| Protocol | Loans | By repaying | By adding collateral | By one or the other |
| -------- | ----- | ----------- | -------------------- | ------------------- |
| XOXNO    | 25    | 8           | 3                    | 8                   |
| Blend    | 12    | 2           | 2                    | 3                   |

So for 10 of 37 it would work today, and the others would have to set money aside first. We thought of a safety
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
- Stellar refuses a copy with another amount, another loan or another borrower;
- when both loans fall, two strangers send it at the same time and it pays once, and the other loan stays down;
- nobody can use it again, and its owner can cancel one.

On Blend it also lets a loan fall below 1, by interest alone, opens its liquidation, and has the safety net call
that off. On 29 December 2026 all 23 claims held, in 261 seconds. `bun run screens:live` does the same from the web
app, in a real browser. The run left these on testnet:

| What happened                         | On XOXNO                                                           | On Blend                                                           |
| ------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| The owner made health fall            | `cd373809062a4e17f9bf5e776dbbfc69abe02add883d2096d4c22dac482f6c51` | `51ad88fc53d9d44162fbe997f36a7e9d0baa8166194ec611528465301a7cd3df` |
| A stranger sent the net               | `d5d49602db2a3743818b579382212729c740d93f3a3c705aa88b4b8b1abe4e19` | `234ea5e3a6615a8dfb9adebdd25516ed72a0785dd9a78f48e75fae92c728e5fd` |
| The other loan fell, and stayed down  | `0f0dd52cab051b18fcd47e789fc9bf8a200e5be9c7ef89380bce81a2d33043b6` | `1971bc7ae42ced4b3ecbe0e4a0b3c9a62d96aa6c4a4e453ffa2cb825787cf164` |
| The owner cancelled one               | `f9b026b1cc1c25b5c71a459857ec7bcc11a59afb74f35abb91edcf7a9b065a69` | `a7abbd21dda7cd1e71f98881cb894fcd29f3460d7009322bbc6816fdbeeac238` |
| A net for more than was owed, earlier | `861c700712730546c8a9d9733188f8d13a9c86eb224251e03c3a8e0aa8cfcd6e` | `f6d64231c3ca9b5c38a756ace0c66ac94e717e0946a53b9000e6af34d22b1a85` |

And the liquidation on Blend: opened in `0b48f32fb7f64e02b66ecd6c752683015107b36c4071bc10d35d1ebee2f02c88`, and
called off in `73b552ff908b5ca9ee82012b8d56f140decda904c53b95db8ff646b326bb8b74`, with health going from 0.999999
to 1.1539.

The loans fall because collateral is taken out or because of interest. Nobody can move a price on testnet, so a
fast fall of the market is not tried.

What nobody has tried: a net on mainnet, many people sending at once, and signing with the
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
bun run judge                                     # 23 claims, in about five minutes
bun run verify --network mainnet --sample all     # every loan that we can find
```

The second also runs on GitHub, on a sample: Actions, verify, Run workflow. It never runs by itself. The reports and recordings that it
makes do not say who holds a position. Five recordings, two of them from mainnet, are fixtures of the unit
tests, so every change is checked against them offline.
