---
title: 'Concepts'
description: 'Every word that Safer uses with a meaning of its own, from health factor and liquidation to safety net, limit, spoke and wad, with where each one is defined in the code.'
---

## A loan

- **Collateral** is what a borrower leaves in a protocol, and **debt** is what they took. Together they are a
  **position**.
- A **leg** is one asset on one side of a position. It has an amount, a value in dollars, and a **weighted** value: the
  part that the protocol counts toward health.
- A **market** is where a leg lives. On Blend it is the address of the asset. On XOXNO it is a **hub** and an asset,
  written `hub1:C…`, because the same asset can be owed in several hubs at different rates.
- The **health factor** is the weighted collateral divided by the weighted debt. Below 1, anybody can liquidate the
  loan. A loan without debt has none. [How it is computed](./health-factor.md).
- A **liquidation** is when somebody else pays part of the debt and takes collateral worth more than that. The
  difference is what the borrower loses. [What it costs](./liquidation-cost.md).
- The **liquidation point** of an asset is the last price at which nothing happens yet, if no other price moves.

The types are in [`position.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/core/src/position.ts) and [`scenario.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/core/src/scenario.ts).

## Interest

A debt grows while nobody touches it, and so does collateral that is lent to others. When the debt grows faster, health goes
down by itself, and some day it is below 1 without any price having moved. Safer counts the days until then from the rates of
now, adding interest to interest every day, and says nothing exact about more than five years.

XOXNO says its rates. Blend does not, so Safer works them out from the settings of the pool, as
[its documentation](https://docs.blend.capital/pool-creators/adding-assets/interest-rates) says. `bun run verify:interest` compares both with what the contracts
really add in a minute. **Rates follow how much of a market is lent, so they change all the time.** When nobody says
them in three seconds, the page shows the loan without this.

## The two protocols

| Word           | Protocol | What it means                                                                                                                                         |
| -------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Controller** | XOXNO    | The one contract that people call to supply, borrow and repay                                                                                         |
| **Account**    | XOXNO    | A loan with a number. Its owner is whoever holds the token with that number                                                                           |
| **Spoke**      | XOXNO    | A group of assets with its own risk settings. An account belongs to one                                                                               |
| **Hub**        | XOXNO    | A place where assets are lent, each with its own interest                                                                                             |
| **Pool**       | Blend    | The contract that lends a set of assets. Safer reads one for each network, [Fixed v2.1](./decisions.md#9-only-the-newest-version-of-blend) on mainnet |
| **Reserve**    | Blend    | One asset of a pool                                                                                                                                   |
| **Backstop**   | Blend    | The insurance behind the pools. Safer uses it only to know which pools are of v2.1                                                                    |

## The safety net

- An **authorization** is a signature on Stellar for one call to one contract with exact arguments. It is not a
  transaction, so somebody else can put it in theirs and pay the fee.
- A **safety net** is one or more authorizations of a borrower to repay their own debt, and a limit, in one line of
  text. The code and the text format also call it a **net**.
- The **limit** is the health below which the borrower wants it sent. Nobody signs the limit, and Stellar does not
  check it.
- The **number** or **nonce** is part of every authorization. Stellar takes each one once. All the authorizations of
  a safety net carry the same, so at most one of them can ever pay.
- The **second half** exists only on Blend. It repays and calls off a liquidation in the same call, for when one has
  already begun.
- A **watcher** is whoever looks at the loan and sends the net when it is time. It can be anybody, with no key.
- To **rehearse** is to ask the network what would happen to a payment, without sending it.

[How it works](./safety-net.md), and [the text format](./net-format.md).

## The network

- A **ledger** is one step of Stellar's history. One closes about every five seconds.
- An **RPC server** answers questions about the network. Safer uses [public ones](./rpc.md).
- A **simulation** runs a call on an RPC server and throws the result away. Every read of Safer is one.
- A **snapshot** is a set of reads that all saw the same ledger. Safer accepts nothing else for a loan.
- An **oracle** is the contract that tells a protocol the price of an asset. Safer uses the prices that each protocol
  uses, and says how old they are.

## Numbers

- A **wad** is a whole number that stands for a decimal, times 10^18. So `1_500000000000000000n` is 1.5. Every amount,
  price and ratio is a wad in a `bigint`, because a `number` would lose digits.
- **Units** are the smallest part of a token, as its contract counts them. The tokens of these protocols on testnet have
  seven decimals.

The arithmetic is in [`fixed.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/core/src/fixed.ts).

## Practice

A **practice loan** is a real loan on testnet with free test money, on the contracts that XOXNO and Blend have there.
Nobody can move a price on testnet, so it falls when its owner takes collateral out.
