---
title: 'Security model'
description: 'Who has to be trusted with what, every attack on a safety net that was considered, what stops it and which test tries it, and what nothing stops.'
---

This page is about how Safer is built. To report a flaw, use the
[security policy](https://github.com/akkuea/akkuea-safer/blob/main/SECURITY.md). For what can go wrong for a borrower,
read the [risks](./risks.md).

## Who has what

| Who                        | What they have                                                                                                                             | The worst that they can do                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| The borrower               | The loan, the money and the key                                                                                                            |                                                                                                                                      |
| Whoever holds a safety net | A signature for one repayment, or a few with one nonce                                                                                     | Pay the borrower's debt too soon, or with the smallest amount that was signed                                                        |
| Our server                 | The addresses that people look up and the safety nets that it looks at, while it answers. On testnet, it also prepares what the page signs | Show a false number, not answer, send a net early, or ask for a signature on something else. It holds no key of a borrower           |
| The public Stellar servers | The addresses that our server asks about                                                                                                   | Not answer, or lie about a read. They cannot change what was signed, and a net that they propose is compared with what was asked for |
| XOXNO and Blend            | The loan and its rules, as before                                                                                                          | The same as without Safer                                                                                                            |

Safer adds no contract, so it adds nobody who can move funds.

## Attacks on a safety net

| Somebody tries to                                           | What stops it                                                                              | Where it is tried                                                                                                                                                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Send the money to their own wallet                          | The signature covers the call. Stellar answers `Error(Auth, InvalidAction)`                | `misuse` in [`misuse.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/misuse.ts), and **Try to steal** in the web app                              |
| Take the collateral out, or pay twice the amount            | The same                                                                                   | The same                                                                                                                                                                     |
| Change the amount, the loan or the borrower in the text     | The same                                                                                   | The judge: "A copy with anything changed is worth nothing"                                                                                                                   |
| Use it twice                                                | Stellar takes a nonce once                                                                 | [`sends a net once, from an account that is not the borrower`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/testnet.test.ts)                       |
| Send two of its amounts, one after another                  | All of them carry one nonce                                                                | [`has smaller amounts under the same number, and only one of them ever works`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/testnet.test.ts)       |
| Pass off a net whose parts could all be used                | `checkNet` refuses parts that differ in nonce, owner, loan, asset or last ledger           | [`refuses amounts that could be paid one after another, or that say something else`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/testnet.test.ts) |
| Have a borrower sign something else as if it were a net     | `termsOf` reads what will be signed, and refuses all but one repayment to a known contract | [`is nothing but one repayment, so it refuses`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/net.test.ts), with over 30 cases                      |
| Have a Stellar server propose another amount, asset or loan | `prepareNet` compares the call with the one that was asked for, argument by argument       | [`signs nothing but what was asked for, whatever the server proposes`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/testnet.test.ts)               |
| Pass off another transfer as a cancellation                 | `isCancel` accepts only a transfer of 0 XLM to oneself                                     | [`a cancellation moves nothing, and does nothing else`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/net.test.ts)                                  |
| Use it after its last day, or after it was cancelled        | Stellar                                                                                    | [`says why a net would not work`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/testnet.test.ts), and the judge                                     |

## What nothing stops

- **What is prepared has to be read before it is signed.** A wallet shows the call and the amount. The practice key of the
  web app signs what our server prepares, which is one more reason why it exists only on testnet. The package prepares it on
  the borrower's side, and refuses anything else than the repayment that was asked for. Version 0.1.1 accepted any
  repayment by them, so update it if you have that one.
- **The limit is not signed.** Stellar does not check health. Whoever holds a net can send it at any time.
- **The smallest amount can go first.** Then the loan has no net any more, and the borrower paid less than they planned.
- **Nobody has to watch.** A watcher that stops looking tells nobody, unless its owner runs it with `--once` on
  [a schedule](./watching.md), where a failure is noticed. Alerts say when a look fails, and not when the computer is off.
- **The wallet can be empty** by the day it matters.

## Keys

- **With a wallet**, the key stays in the wallet. Safer asks for signatures through the interface of
  [SEP-43](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0043.md).
- **Without one**, on testnet, the browser makes an Ed25519 key that cannot be exported and keeps it in its own storage.
  The code is `practiceSigner` in [`wallet.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/client/wallet.ts).
- **To pay fees**, whoever sends nets makes a new account on testnet with free test money. It holds nothing else.
- No key of anybody is in the repository. The package is published without a token, because
  [npm trusts the workflow](https://github.com/akkuea/akkuea-safer/blob/main/.github/workflows/publish.yml).

## The web app

- An address travels in the body of a request, and stays behind the `#` of the page. So it is in no server's log.
  [`takes questions only in a body, which no log keeps`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/test/app.test.ts).
- The log of our server has the time, the kind of an error and which Stellar server failed, and never the message, which could hold an address
  ([`service.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/server/service.ts)). There is no database.
- The page loads nothing from anywhere else and fits in no frame.
  [`loads nothing from elsewhere and fits in no frame`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/test/app.test.ts).
- What the browser asks is checked field by field in [`desk.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/server/desk.ts) and
  [`asks.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/server/asks.ts).

## Dependencies

- To run, the code needs one library: `@stellar/stellar-sdk`. The web page needs none.
- Versions are locked in `bun.lock`, and the actions of our workflows are fixed to a commit.

## What would make it safer

An outside review of [`packages/actions`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/README.md), which is what decides a payment. [Review the code](./review.md) says where to start. Until a second person has
done that, [nothing signs on mainnet](./decisions.md#13-payments-run-on-testnet-only).
