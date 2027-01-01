---
title: 'The text of a safety net'
sidebarTitle: 'Text format'
description: 'The written format of a safety net, version 1: its parts, what each authorization has to say, and how to check, send and cancel one in any language without our code.'
---

A safety net is one line of text. This is what it holds, so that anybody can write a wallet that makes one or a
watcher that sends one, in any language and without our code. It is version 1, for testnet.

```
safer-net-1 . 1_2000 . <authorization> [ . <authorization> … ]
```

| Part                | What it is                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| `safer-net-1`       | The version. Refuse any other.                                                                                |
| `1_2000`            | The limit: send it when health falls below this. `_` is the decimal point. Four decimals                      |
| First authorization | The largest amount: a signed `SorobanAuthorizationEntry`, in XDR and base64, with `-` for `+` and `_` for `/` |
| Right after it      | Only on Blend: the same amount, for once a liquidation has begun                                              |
| Any that follow     | Smaller amounts, from large to small, each with its own second one on Blend. Four amounts at most             |

The parts are joined with dots. The limit is a wish and nobody signs it. Everything else is under the signature of
the borrower.

## What an authorization has to say

Whoever receives one reads what was signed, and refuses it unless all of this holds:

1. Its credentials are those of an account, a `G…` address: the **owner**.
2. It allows one call to a contract that the reader knows, with the owner as the first argument:

   | Protocol   | Contract       | Call                                                                              |
   | ---------- | -------------- | --------------------------------------------------------------------------------- |
   | XOXNO      | The controller | `repay(owner, account, [((hub, asset), amount)])`, with one asset                 |
   | Blend v2.1 | The pool       | `submit(owner, owner, owner, [request])`, with one request of type 5, a repayment |

   One that [pays with the loan itself](./collateral.md) makes another call:

   | Protocol   | Call                                                                                                                                                                                 |
   | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
   | XOXNO      | `repay_debt_with_collateral(owner, account, (hub, asset), amount, (hub, asset), exchange, close)`, with the same hub and asset twice, `exchange` as empty bytes and `close` as false |
   | Blend v2.1 | `submit_with_allowance(owner, owner, owner, [repay, take])`: a request of type 5 and one of type 3, for the same asset and amount                                                    |

3. Under the first kind of call there is exactly one other: `transfer(owner, to, amount)` of the same asset and the same amount,
   where `to` is the vault of XOXNO or the pool of Blend. Nothing is under it. Under the second kind there is none at all.

The one for a liquidation, on Blend, has one more request in the same call, the last: type 9 for the same asset, with an amount of 0. That one calls it off.

All of them have the same owner, loan, asset, kind of call, last ledger and **nonce**. Refuse a net where one differs. Stellar takes each nonce once, so at most one of them can ever pay.

[`net.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/net.ts) does these checks, and [its tests](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/net.test.ts)
try to get past them.

## How to send one

1. Read the health of the loan. If it is at or above the limit, wait.
2. Make a transaction with that one call and that one authorization, from any account that can pay the fee, and
   simulate it.
3. If Blend refuses it with error 1212, a liquidation has begun. Use the one for that, with the same amount.
4. If the token refuses it with error 10 or 13, the wallet holds less than that. Start again at 2 with the next smaller amount. For any other refusal, do not.
5. Ask for more resources than the simulation says, because other people move the same market.
   [Why](./decisions.md#15-more-resources-than-the-network-says-that-a-call-needs).
6. Send it. If it fails in a ledger, the signature is still good, and it can go again.

`Error(Auth, ExistingValue)` means that somebody sent it already, or that its owner cancelled it. Both are the end.

## How to cancel one

The owner signs another authorization with the same nonce, for a `transfer` of 0 XLM from themselves to themselves,
and somebody sends it. After that, Stellar refuses every copy of the net.
