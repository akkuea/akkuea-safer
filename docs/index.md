---
title: 'Akkuea Safer'
sidebarTitle: 'What it is'
description: 'What Safer does, for whom, what works today and what does not. Safer says how far a loan on Stellar is from liquidation, and lets its owner sign a repayment in advance.'
---

If you borrow against your XLM and its price falls too far, anyone can sell part of it to pay your debt, and keep a
bonus. That is a liquidation. Safer does two things about it, for loans on
[XOXNO Lending](https://github.com/XOXNO/rs-lending-xlm) and [Blend v2.1](https://docs.blend.capital), two lending
protocols on Stellar:

1. **It says how close a loan is.** It reads the loan from the contracts and answers "XLM can fall 3.2%", what
   would fix it, and what a liquidation would cost.
2. **It lets the borrower sign a safety net.** That is one repayment, signed in advance. If the health of the loan
   falls below a limit, anybody who has it can send it, and all they can do with it is pay that debt.

Safer has no smart contract of its own, holds no money and asks for no key.

![A loan has room above the line where liquidation starts. When the price falls, it loses room. If nobody acts, others sell the collateral. With Safer, the borrower sees it coming and repays or adds collateral in time.](./diagrams/idea-light.svg)

## Where to go

| You want to                               | Read                                                                                                             |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Try it, or run it yourself                | [Quickstart](./quickstart.md)                                                                                    |
| Understand the words                      | [Concepts](./concepts.md)                                                                                        |
| Know how a signature can protect a loan   | [The safety net](./safety-net.md), and then [its risks](./risks.md)                                              |
| Put it in a wallet, a lending page, a bot | [Read loans](./sdk.md), [sign and watch](./sdk-safety-nets.md), [every export](./sdk-reference.md)               |
| Watch a safety net in another language    | [Its text format](./net-format.md)                                                                               |
| Check that all of this is true            | [Claims and proof](./claims.md), and then [the results](./verification.md)                                       |
| Find your way in the code                 | [Architecture](./architecture.md), [how health is computed](./health-factor.md), [development](./development.md) |

## What works, and where

| Part                                                      | Mainnet                       | Testnet |
| --------------------------------------------------------- | ----------------------------- | ------- |
| Read loans on XOXNO and on Blend v2.1                     | Yes                           | Yes     |
| Distance to liquidation, scenarios, what would fix a loan | Yes                           | Yes     |
| Compare our number with the contract                      | Yes                           | Yes     |
| Tell you when health is low, from the command             | Yes                           | Yes     |
| Pay, and sign, send, watch and cancel a safety net        | Only a simulation, not a send | Yes     |
| Pay a smaller amount when the wallet holds less           | No                            | Yes     |
| Call off a liquidation that has begun, on Blend           | No                            | Yes     |
| A practice loan with free test money                      | No                            | Yes     |

Everything that signs stays on testnet until a second person has reviewed that code.
[Why](./decisions.md#13-payments-run-on-testnet-only).

## What it is not

- **Not a promise.** A safety net lowers the odds of a liquidation. Prices can move faster than anything that
  watches them.
- **Not automatic by itself.** Somebody has to watch, and the money has to be in the borrower's wallet.
- **Not audited, and without users yet.** Nobody outside the project has reviewed the code.
- **Not affiliated with XOXNO or Blend.** Safer calls their contracts, which belong to them.

[All that is missing](./claims.md#not-true-yet).

## Where it lives

- **Code:** [github.com/akkuea/akkuea-safer](https://github.com/akkuea/akkuea-safer), under Apache 2.0
- **Web app:** [safer.acachete.xyz](https://safer.acachete.xyz)
- **This documentation:** [akkuea.mintlify.site](https://akkuea.mintlify.site), and as Markdown in [`docs`](https://github.com/akkuea/akkuea-safer/tree/main/docs)
- **Package:** [`@akkuea/safer`](https://www.npmjs.com/package/@akkuea/safer) on npm
