---
title: 'The safety net'
description: 'How a repayment signed in advance protects a loan on Stellar with no contract and no key handed over. What is signed, what Stellar checks, when it is sent, and what each state means.'
---

Protecting a loan while its owner sleeps usually costs trust: the loan moves into somebody's contract, or a service
holds a key or a reserve. A safety net needs neither. The borrower signs one repayment today, and somebody else can send it
later.

**It works on testnet only**, on XOXNO and on Blend v2.1.

![How a safety net works. The borrower signs one repayment and keeps the loan, the money and the keys. Anyone can hold the signature and look at the loan. When health falls below the limit, they send it. Stellar checks it, and XOXNO or Blend takes the payment from the wallet of the borrower. Stellar refuses another amount, another loan, a second use, a late one and a cancelled one.](./diagrams/net-light.svg)

## Why a signature can wait

On Stellar, a contract asks "did this person allow this call?". The answer can be an authorization entry
(`SorobanAuthorizationEntry`) that was signed apart from any transaction. It names:

- one call: the contract, the method and every argument,
- the calls that this one may make, here one `transfer` of the same amount,
- a nonce, which the network accepts once,
- the last ledger in which it is valid.

So a borrower signs a call to the protocol's own `repay` (XOXNO) or `submit` (Blend). Whoever has the entry puts it in
a transaction of their own and pays the fee. The money goes from the borrower's wallet to the protocol.

## The life of one

1. **Prepare.** Safer simulates the repayment, and the protocol answers with the authorization that it would need.
   Safer refuses that answer unless it is one repayment to a contract that it knows.
2. **Sign.** The wallet of the borrower signs each part: one for each amount, and on Blend two.
3. **Hold.** The signed parts and the limit become [one line of text](./net-format.md). Anybody can keep it.
4. **Watch.** Whoever has the text reads the health of the loan, again and again. [Three ways](./watching.md).
5. **Send.** When health is below the limit, they send it. It works once.
6. **Or end.** It expires after a week, unless the borrower chose otherwise. The web app and the package allow 28 days at
   most, and Stellar takes about 29. Its owner can cancel it before.

The code of steps 1, 2 and 5 is [`testnet.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/testnet.ts), of step 3
[`net.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/net.ts), and of step 4 [`watch.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/watch.ts).

## What Stellar checks, and what it does not

| Question                                   | Who answers                                       |
| ------------------------------------------ | ------------------------------------------------- |
| Is this the call that the borrower signed? | Stellar. Any change makes the signature worthless |
| Was this nonce used before?                | Stellar                                           |
| Has it expired?                            | Stellar                                           |
| Does the wallet hold the money?            | The token's contract                              |
| Is more paid than is owed?                 | The protocol, which takes only what is owed       |
| **Is health below the limit?**             | **Whoever watches. Nothing on the network does**  |

The last row is the price of having no contract. A watcher who lies can pay the borrower's debt sooner than they wanted,
from the money that they set aside for that. It cannot take money for itself. [All the risks](./risks.md).

## When a liquidation has begun, on Blend

Blend sells the collateral in an auction that takes minutes. While it is open, the pool refuses every call of the
borrower that leaves it open, with error 1212. It accepts a repayment that also calls the auction off in the same call, if
health ends above 1.

So on Blend the borrower signs both calls, with the same nonce. Before a liquidation only the plain one works, and during
one only the other. Stellar takes the nonce once, so at most one can ever pay.

On XOXNO a liquidation is a single transaction. There is nothing to call off, and the net has to arrive first.

## When the wallet holds less

A repayment that a wallet cannot make in full fails and pays nothing. So a borrower can sign up to four amounts, all with
one nonce. A watcher tries the largest first, and goes to the next one only when the token says that the balance is too
small.

## In two steps

Paying a quarter of a debt because of a dip that lasted an hour is a pity. So a borrower can sign two nets for one loan: one
pays a small amount at the limit, and the other pays more, only if health goes on falling to a lower limit. Each has a nonce
of its own, because both may have to pay.

- **They go in order.** A watcher of both looks at the one with the highest limit first, and at the next one after that, so
  the second sees what the first did. In a deep fall it sends both, one right after the other.
- **Nobody is forced to that order.** Whoever has both could send both, as with any net: all that they can do is repay this
  loan, by those two amounts.
- **On Blend that is four signatures**, two for each.

The web app splits the amount in half, and its second limit is halfway between the first one and liquidation: 1.10 after
1.20. [With the package](./sdk-safety-nets.md#start-from-the-health-you-want) you choose both.

## With the loan itself

A loan that holds some of what it owes as collateral can pay with that, and then the wallet can be empty. The protocol crosses one out
against the other, so nothing is sold. [Who it is for, and what it costs](./collateral.md).

## What a watcher does

This is all of [`lookAfter`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/watch.ts), in words:

1. Check that the text is a safety net, and read the loan's health at one ledger.
2. Rehearse the largest amount. If a liquidation has begun, rehearse its second half.
3. If the wallet is short, do the same with the next amount. For any other problem, stop there.
4. If a rehearsal works, and health is below the limit or a liquidation has begun, send it. Otherwise wait.
5. Read the health again and report it.

Two watchers can do this at the same moment. The network takes the first one, and the other is refused.

## What each state means

| State     | It means                                                             | Is it over? |
| --------- | -------------------------------------------------------------------- | ----------- |
| `waiting` | It would work, and health is at or above the limit                   | No          |
| `sent`    | This look sent it, and the repayment is in a ledger                  | Yes         |
| `used`    | Somebody sent it before, or its owner cancelled it                   | Yes         |
| `expired` | Its last ledger has passed                                           | Yes         |
| `short`   | The wallet, or the loan when it pays by itself, does not hold enough | No          |
| `auction` | A liquidation has begun on Blend, and this net has no second half    | No          |
| `forged`  | The signature is not for this call                                   | No          |
| `refused` | The protocol refuses it for another reason                           | No          |

A net that is `short` works again when money comes back to the wallet, which is why it is not over. One that is `forged`
never will, though the code goes on looking.

## How one is cancelled

The owner signs the same nonce again, on a transfer of 0 XLM from themselves to themselves, and somebody sends that.
From then on Stellar refuses every copy of the net. Deleting a copy cancels nothing.

## It happened

On testnet, on 29 December 2026, for Blend: a loan fell to a health of 1.0450, below its limit of 1.20, in
[`3a0fbe70…`](https://stellar.expert/explorer/testnet/tx/3a0fbe70e697e80301668e00e13d2d52521a15f718e0927f1bebb2341f2cb141).
A stranger sent the net, and health was 1.3933, in
[`00baab5a…`](https://stellar.expert/explorer/testnet/tx/00baab5a207fcf427ad3d5c6a68366515f877fb7bb689a3a3179e7c37fa7bca6).
[Every transaction, on both protocols](./verification.md#the-safety-net). `bun run judge` does it again while you look.

## Read next

- [The risks](./risks.md) of trusting one
- [Paying with the loan itself](./collateral.md), with an empty wallet
- [The security model](./security.md): each attack, and what stops it
- [The decision](./decisions.md#12-a-signature-in-advance-instead-of-a-reserve-or-a-contract), and what we gave up
