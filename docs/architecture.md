---
title: 'Architecture'
description: 'The nine packages of the repository, which one depends on which, and the path of a lookup and of a safety net through the code, file by file.'
---

Safer is TypeScript, in one repository with nine packages. Bun runs it and tests it. The one library that it needs to run
is Stellar's own, `@stellar/stellar-sdk`.

## The packages

Each row uses only rows above it.

| Package                                                                                  | What it does                                                              | Writes to the network? |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------- |
| [`core`](https://github.com/akkuea/akkuea-safer/blob/main/packages/core/README.md)       | The math of a position, on whole numbers. No protocol, network or library | No                     |
| [`soroban`](https://github.com/akkuea/akkuea-safer/blob/main/packages/soroban/README.md) | Reads contracts at one ledger, through several servers                    | No                     |
| [`blend`](https://github.com/akkuea/akkuea-safer/blob/main/packages/blend/README.md)     | Turns a Blend position into one that `core` understands                   | No                     |
| [`xoxno`](https://github.com/akkuea/akkuea-safer/blob/main/packages/xoxno/README.md)     | The same for an account of XOXNO                                          | No                     |
| [`actions`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/README.md) | Pays, and prepares, reads, sends and cancels safety nets                  | **Testnet only**       |
| [`sdk`](https://github.com/akkuea/akkuea-safer/blob/main/packages/sdk/README.md)         | What others install, as `@akkuea/safer`                                   | Through `actions`      |
| [`cli`](https://github.com/akkuea/akkuea-safer/blob/main/packages/cli/README.md)         | The command, `safer`                                                      | Through `actions`      |
| [`web`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/README.md)         | The web app and its server                                                | Through `actions`      |
| [`verify`](https://github.com/akkuea/akkuea-safer/blob/main/packages/verify/README.md)   | The judge, the comparisons, the backtest and the mistakes made on purpose | Through `actions`      |

![One package between the protocols and whoever builds. On top, a wallet, a lending page or a bot of somebody else, and the web app and the command of Safer. All of them use the package called @akkuea/safer: it reads loans, says how far they are from liquidation, and signs and watches safety nets. Under it are the contracts of XOXNO and Blend, which nobody had to change.](./diagrams/packages-light.svg)

Only [`testnet.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/testnet.ts) sends transactions. It takes the network's name from the settings
of testnet, and has no option for another. So no caller above it can reach real money.

## The path of a lookup

1. The browser sends an address in the body of `POST /api/loans`.
   [`app.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/server/app.ts) checks it.
2. [`reader.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/sdk/src/reader.ts) asks both protocols whether the address has something there. For XOXNO it
   lists the account tokens of the address, and for Blend its position in the pool.
3. For each loan, `snapshot` reads balances, interest, prices and risk factors at one ledger. Settings that rarely
   change, such as the oracle of a pool, are remembered for five minutes.
   [`fallback.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/soroban/src/fallback.ts) goes to the next server when one fails.
4. [`decode.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/soroban/src/decode.ts) checks the shape of every answer. If a contract changes, the read
   fails and says which field, instead of giving a wrong number.
5. The adapter of the protocol makes a `Position` with [the contract's own rounding](./health-factor.md).
6. The answer goes back with every digit. The browser does the scenarios, with the same `core`, without asking again.

![The browser sends an address to the Safer server. The server reads the contracts of XOXNO and Blend through four public Stellar servers, in order, and answers with every figure.](./diagrams/system-light.svg)

Whoever uses the package skips steps 1 and 6: it asks the network by itself.

## The path of a safety net

1. `prepareNet` in [`testnet.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/testnet.ts) simulates the repayment and takes the authorization
   that the protocol asks for.
2. `termsOf` in [`net.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/net.ts) reads what it says, and refuses anything else than one
   repayment.
3. [`authorize.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/authorize.ts) writes the other parts with the same nonce: the smaller amounts,
   and on Blend the second halves.
4. The wallet signs each one. `signNet` puts the signatures in, and `netToText` makes the line of text.
5. `lookAfter` in [`watch.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/watch.ts) is one look of a watcher. The web app, the command and the
   package all call it.
6. `sendNet` sends it from an account made for paying fees, with
   [30% more resources](./decisions.md#15-more-resources-than-the-network-says-that-a-call-needs) than the simulation says.

[What each step protects against](./security.md).

## Where to look for something

| Question                                        | File                                                                                                                                                                                                                               |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which contracts does it call?                   | [`xoxno/src/deployments.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/xoxno/src/deployments.ts), [`blend/src/deployments.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/blend/src/deployments.ts) |
| Which servers does it ask?                      | [`soroban/src/networks.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/soroban/src/networks.ts)                                                                                                                     |
| What makes a safety net valid?                  | [`actions/src/net.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/net.ts)                                                                                                                               |
| When is it sent?                                | [`actions/src/watch.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/watch.ts)                                                                                                                           |
| How do practice loans open and fall?            | [`actions/src/practice.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/practice.ts)                                                                                                                     |
| When does the web app say that a loan is close? | [`web/src/client/risk.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/client/risk.ts)                                                                                                                       |
| What does the judge check?                      | [`verify/src/judge.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/verify/src/judge.ts)                                                                                                                             |

## Choices that shape it

- [No contract of our own](./decisions.md#1-no-smart-contracts-of-our-own)
- [Our server reads the network, not the browser](./decisions.md#6-our-server-reads-the-network-not-the-browser)
- [No framework in the browser](./decisions.md#7-no-framework-in-the-browser)
- [Several public servers, in order](./decisions.md#11-several-public-servers-in-order)
- [One package for others](./decisions.md#16-one-package-for-others-and-no-server-of-ours)
