# The text of a safety net

A safety net is one line of text. This is what it holds, so that anybody can write a wallet that makes one or a
watcher that sends one, in any language and without our code. It is version 1, for testnet.

```
safer-net-1 . 1_2000 . <authorization> [ . <authorization> ]
```

| Part                 | What it is                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `safer-net-1`        | The version. Refuse any other.                                                            |
| `1_2000`             | The limit: send it when health falls below this. `_` is the decimal point. Four decimals  |
| First authorization  | A signed `SorobanAuthorizationEntry`, in XDR and base64, with `-` for `+` and `_` for `/` |
| Second authorization | Only on Blend: the same repayment for once a liquidation has begun                        |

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

3. Under that call there is exactly one other: `transfer(owner, to, amount)` of the same asset and the same amount,
   where `to` is the vault of XOXNO or the pool of Blend. Nothing is under it.

The second authorization, on Blend, has a second request in the same call: type 9 for the same asset, with an amount of 0. That one calls off the liquidation. Its owner, asset, amount, last ledger, pool and **nonce** have to be
those of the first. Stellar takes each nonce once, so at most one of the two can ever pay.

[`net.ts`](../packages/actions/src/net.ts) does these checks, and [its tests](../packages/actions/test/net.test.ts)
try to get past them.

## How to send one

1. Read the health of the loan. If it is at or above the limit, wait.
2. Make a transaction with that one call and that one authorization, from any account that can pay the fee, and
   simulate it.
3. If Blend refuses the first one with error 1212, a liquidation has begun. Use the second.
4. Ask for more resources than the simulation says, because other people move the same market.
   [Why](decisions.md#15-more-resources-than-the-network-says-that-a-call-needs).
5. Send it. If it fails in a ledger, the signature is still good, and it can go again.

`Error(Auth, ExistingValue)` means that somebody sent it already, or that its owner cancelled it. Both are the end.

## How to cancel one

The owner signs another authorization with the same nonce, for a `transfer` of 0 XLM from themselves to themselves,
and somebody sends it. After that, Stellar refuses every copy of the net.
