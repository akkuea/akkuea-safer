---
title: 'Package reference'
sidebarTitle: 'Reference'
description: 'Every function and error, and the main types, that @akkuea/safer, @akkuea/safer/practice and @akkuea/safer/math export, with their options, defaults and what they throw.'
---

Every amount, price, ratio and health factor is a wad: a `bigint` with 18 decimals. Amounts are in whole tokens.

## @akkuea/safer

### createSafer(options?)

Reads loans. It only reads, on either network.

| Option      | Type                             | Default                                     |
| ----------- | -------------------------------- | ------------------------------------------- |
| `network`   | `'mainnet'` or `'testnet'`       | `'mainnet'`                                 |
| `servers`   | A list of `Server`, at least one | [The public ones](./rpc.md) of that network |
| `onFailure` | `(server, error) => void`        | Nothing                                     |
| `transport` | `Transport`                      | The servers. For tests                      |

It returns:

| Method                               | Answers                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `loansOf(address)`                   | A `Lookup`: the loans of a `G…` or `C…` address. Throws a `TypeError` when it is no address             |
| `xoxnoLoan(account)`                 | The `Loan` with that number on XOXNO, or `null` when it holds nothing                                   |
| `follow(address, { every, signal })` | An async generator of `Seen`, one every minute unless told otherwise. A look that fails does not end it |

When no server answers, `loansOf` and `xoxnoLoan` reject.

### Loan and Lookup

| Field of `Lookup` | What it is                                                                  |
| ----------------- | --------------------------------------------------------------------------- |
| `network`         | Which one was read                                                          |
| `loans`           | A list of `Loan`                                                            |
| `leftOut`         | Accounts on XOXNO that were not read, because the address has more than ten |

| Field of `Loan`  | On              | What it is                                                                      |
| ---------------- | --------------- | ------------------------------------------------------------------------------- |
| `status`         | All             | `'valued'` or `'unpriced'`                                                      |
| `id`             | All             | `xoxno-8` or `blend-C…`                                                         |
| `source`         | All             | The protocol, and its account number or its pool                                |
| `ledger`         | All             | `sequence`, and `closedAt` in Unix seconds                                      |
| `names`          | All             | What to call each asset, by address                                             |
| `position`       | `valued`        | `collateral` and `debt`, each a list of `Leg`                                   |
| `prices`         | `valued`        | For each asset, `usd` and `observedAt`                                          |
| `reportedHealth` | `valued`, XOXNO | What the contract says. `null` without debt                                     |
| `liquidation`    | `valued`, XOXNO | The settings that decide [what a liquidation costs](./liquidation-cost.md)      |
| `rates`          | `valued`        | What interest adds in a year, for `interestOf`. Absent when nobody said in time |
| `asset`          | `unpriced`      | The one that has no accepted price                                              |
| `holdings`       | `unpriced`      | The amounts, without values                                                     |

A `Leg` has `market`, `asset`, `amount`, `value` and `weighted`. [What they mean](./concepts.md#a-loan).

### riskOf(loan)

Takes a `ValuedLoan` and asks the network for nothing.

| Field of `Risk` | What it is                                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `health`        | The health factor, or `null` when nothing is owed                                                                                                             |
| `liquidatable`  | Whether anybody can liquidate it now                                                                                                                          |
| `moves`         | Each price that would start a liquidation if it moved alone, the shortest first. Rises past triple are left out, and there are none once it can be liquidated |

A `Move` has `asset`, `name`, `direction` (`'falls'` or `'rises'`), `distance` as a share, `price` in dollars, and `age` in
seconds.

### interestOf(position, rates)

From version 0.1.4 on. What [interest alone](./concepts.md#interest) does to a loan: `days` until it can be liquidated if no price and no rate changed, or `null`
when that is more than five years away, and what a year adds to all of its `collateral` and `debt`, as shares. `null` when
nothing is owed or a market has no rate. Give it the `position` and the `rates` of a `ValuedLoan`, when it has them.

### repaymentFor(loan, health)

What to repay to reach that health, of the debt that counts the most: `{ market, asset, name, amount }`. When that debt is
not enough, all of it. `null` when nothing is owed or health is already there. The target has to be above 1.

### stepsFor(loan, steps)

From version 0.1.4 on, as is the `health` of a practice loan.
What to repay in one or more safety nets, from the health that each should go back to. Each step has a `limit` and a `goal`, and
the highest limit goes first, or it throws a `RangeError`. Answers `{ market, asset, name, amount, limit, goal }` for each, ready for
`sign`. Each amount counts on the steps before it being paid, and there are fewer when those already repay everything.

### createNets()

Safety nets, on testnet only.

| Method                                      | What it does                                                                                                            |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `sign(wallet, wish)`                        | Has the wallet sign, and answers the net as text                                                                        |
| `read(net)`                                 | Answers `NetTerms`, from what was signed. Throws a `NetError` for anything else                                         |
| `look(net)`                                 | Looks once, and sends it if it is time. Answers a `NetLook`                                                             |
| `watch(net, { every, signal })`             | An async generator of `NetLook`, every 15 seconds unless told otherwise. Ends when it is over                           |
| `reserve(wallet, { loan, market, amount })` | Adds some of what a loan owes to it, as collateral, and answers the hash. It needs a `TransactionWallet`. From 0.1.4 on |
| `cancel(wallet, net)`                       | Has its owner cancel it, and answers the hash of the transaction                                                        |

| Field of `Wish` | What it is                                                                                                        | Default    |
| --------------- | ----------------------------------------------------------------------------------------------------------------- | ---------- |
| `loan`          | A loan that was read on testnet                                                                                   |            |
| `market`        | Which debt: the `market` of a leg                                                                                 |            |
| `amount`        | How much to repay                                                                                                 |            |
| `orElse`        | Up to three smaller amounts, for a wallet that holds less                                                         | None       |
| `limit`         | Send it when health is below this. The text keeps four decimals of it                                             |            |
| `from`          | What pays: `'wallet'`, or `'loan'` for [collateral of the same asset in the loan](./collateral.md). From 0.1.4 on | `'wallet'` |
| `days`          | A whole number from 1 to 28. Anything else throws a `RangeError`                                                  | 7          |

`NetTerms` has `loan`, `owner`, `market`, `asset`, `amount`, `orElse`, `from`, `limit`, `expires` (the last ledger in which Stellar takes it) and `stopsLiquidation`.

Every `NetLook` has `state` and `over`. With `waiting` it also has `health` and the `amount` that the wallet could pay now. With
`sent`, also `health`, `after`, `amount`, `hash` and `calledOff`. With `unreachable`, the `error`. The others have `health`.
[All the states](./safety-net.md#what-each-state-means).

### shareOf(amount, percent)

A share of an amount, rounded down: `shareOf(debt.amount, 25)` is a quarter.

### Wallets

| Type                | What it needs                                                                       |
| ------------------- | ----------------------------------------------------------------------------------- |
| `Wallet`            | `address`, and `signAuthEntry(entry, { address, networkPassphrase })`, as in SEP-43 |
| `TransactionWallet` | Also `signTransaction(xdr, options)`. Practice loans and `reserve` need it          |

### Errors

| Error         | When                                                                                         |
| ------------- | -------------------------------------------------------------------------------------------- |
| `NetError`    | A text or an authorization is not a safety net, or the protocol would refuse it at its limit |
| `SendError`   | The network or a protocol refused, before sending or in a ledger. `sign` can throw it too    |
| `WalletError` | A wallet answered something else than a signature                                            |

### The rest

- `parseWad(text)`, `formatWad(wad, decimals)` and `healthFactor(position)`, which are also in `math`.
- `publicServers`: `gateway`, `ankr`, `sorobanRpc` and `lightsail`, each with a `name`, a `url` and its `limits`.
- `createReader(transport, network, options)`: what `createSafer` uses inside, for whoever has a transport of their own.
- Types: `FollowOptions`, `Leg`, `LoanId`, `Nets`, `Position`, `Query`, `Reader`, `ReaderOptions`, `Repayment`, `Safer`,
  `SaferOptions`, `Source`, `UnpricedLoan` and those above.

## @akkuea/safer/practice

| Function                                        | What it does                                                                                              |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `practiceWallet()`                              | A `TransactionWallet` with a new key, which is lost when the program ends                                 |
| `createPractice()`                              | Loans on testnet with free test money:                                                                    |
| `.open(wallet, 'xoxno' or 'blend', { health })` | Opens one with that health, from 1.15 to 10, or 1.30 without it. Answers its `LoanId`. Safe to call again |
| `.fall(wallet, loan)`                           | Takes collateral out until health is 1.10 on XOXNO or 1.045 on Blend. Answers the hash                    |
| `.giveBack(wallet, loan)`                       | Repays with what the wallet has left. Answers the hash, or `null` with nothing to repay                   |

## @akkuea/safer/math

No network and no other package. The code is [`packages/core`](https://github.com/akkuea/akkuea-safer/blob/main/packages/core/README.md).

| Export                                         | What it does                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------ |
| `WAD`, `parseWad`, `formatWad`                 | One, and the way from text and back                                            |
| `mulDiv(a, b, divisor, rounding)`              | `a × b / divisor`, exact, rounded once `'up'` or `'down'`                      |
| `rescale(value, from, to, rounding)`           | From one number of decimals to another                                         |
| `createPosition({ collateral, debt })`         | Checks the legs. Throws an `InvalidPositionError`                              |
| `healthFactor(position)`, `total(legs, field)` | [Health](./health-factor.md), and a sum of `'value'` or `'weighted'`           |
| `liquidationPoint(position, asset)`            | `liquidatable`, `unreachable`, or the last safe `multiple` of today's price    |
| `withPrices(position, multiples)`              | The position after prices move                                                 |
| `repayToReach`, `depositToReach`               | How much brings one market to a health. `null` when it is not enough           |
| `withRepayment`, `withDeposit`                 | The position after that                                                        |
| `atTheLine(position)`, `costOf(liquidation)`   | The position when all its collateral falls alike to the line, and what is lost |
| `PriceUnavailableError`                        | No health factor exists, because the protocol refuses a price                  |

It also exports the types `Holding`, `Holdings`, `LendingAccount`, `Leg`, `Liquidation`, `LiquidationPoint`, `Position`,
`Price` and `Rounding`.

## Versions

What the package exports does not change without a new version. The source of each one is the
[tag](https://github.com/akkuea/akkuea-safer/tags) with its number, and npm shows the commit that it was built from.
