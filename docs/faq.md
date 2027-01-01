---
title: 'Questions'
description: 'Short answers about safety, cost, wallets, protocols, privacy and mainnet, each with a link to the page that has the whole answer.'
---

## Can somebody steal my money with a safety net?

No. The signature allows one repayment of your own debt, and Stellar refuses it on anything else. Whoever has it can send
it sooner than you wanted. [The attacks that we tried](./security.md#attacks-on-a-safety-net).

## Does it guarantee that I will not be liquidated?

No. Prices can fall faster than anything that watches them, somebody has to be watching, and the money has to be in your
wallet. [All the risks](./risks.md).

## Can I use it with real money?

You can look up real loans, and ask the contract whether it would take a payment. Signing works on testnet only, until a
second person has reviewed that code. [Why](./decisions.md#13-payments-run-on-testnet-only).

## Why not a smart contract?

A contract could check health on the network and work out the amount. It would also be new code to trust with everybody's
loans, and it would need audits. [What we gave up](./decisions.md#12-a-signature-in-advance-instead-of-a-reserve-or-a-contract).

## Who watches my loan?

Whoever you choose: a page left open, a computer that runs the command, a schedule of your own, or a friend. Safer runs no
service that does. [Three ways](./watching.md). The command can also
[write to your phone](./watching.md#follow-a-loan-on-mainnet-too) when the health of a loan on mainnet is low.

## Does the money have to wait in my wallet?

Not if the loan holds some of what it owes as collateral. Then a net can pay with that, and the wallet can be empty.
[What that costs](./collateral.md#what-it-costs).

## What does it cost?

Safer charges nothing. Whoever sends the net pays the fee of the network, and on testnet that is test money.

## What if I repay by hand first?

The net still works while something is owed, and pays at most that. If nothing is owed, nobody has a reason to send it. If you do not want it any
more, [cancel it](./safety-net.md#how-one-is-cancelled).

## Which wallets work?

In your own app, any wallet with the `signAuthEntry` of SEP-43. In our web app, a key that the browser makes, or the Varial
extension, which was not tried with the extension itself. [How to connect one](./sdk-safety-nets.md#connect-a-wallet).

## Which loans does it read?

Every account of XOXNO Lending, and the Fixed v2.1 pool of Blend. Not Blend v2, and not other pools in the web app.
[Why](./decisions.md#9-only-the-newest-version-of-blend).

## Why is my health factor missing?

Your protocol does not accept its own price for something in your loan at this moment, so no health factor exists. Safer
shows the amounts and does not guess.

## Does Safer know who I am?

Our server sees the address that you look up while it answers, and does not keep it. The public Stellar servers see it too.
[What is kept](./server.md#what-it-keeps).

## Is it part of XOXNO or Blend?

No. It calls their contracts, which belong to them.

## What is the license?

[Apache 2.0](https://github.com/akkuea/akkuea-safer/blob/main/LICENSE).
