---
title: 'Review the code'
description: 'For a developer from outside the project who wants to check the code that decides a payment: what to read first, what to try to break, what is already known, and how to write down what was found.'
---

Nobody outside the project has reviewed this code yet. It is the reason why
[nothing signs on mainnet](./decisions.md#13-payments-run-on-testnet-only). The part that decides a payment is small
enough to read in one sitting.

## What to read, in this order

All of it is in [`packages/actions/src`](https://github.com/akkuea/akkuea-safer/tree/main/packages/actions/src).

1. [`net.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/net.ts): what counts as a safety net.
   `termsOf` reads what is signed, and `checkNet` refuses amounts that could be paid one after another.
2. [`payment.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/payment.ts) and
   [`authorize.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/authorize.ts): how the calls to
   XOXNO and Blend are built.
3. [`testnet.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/testnet.ts): how a net is prepared,
   signed, rehearsed and sent. `prepareNet` is the last look before a wallet is asked.
4. [`watch.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/watch.ts): when a net is sent, and
   which of its amounts.

## Questions to answer

- Can a text that `netFromText` accepts do anything else than one repayment of the loan that it names?
- Can two amounts of one net both be paid?
- Can a Stellar server that lies make a borrower sign something that they did not ask for?
- Can whoever watches a loan do more than pay its debt, or be made to lose money of their own?
- Does any page of this documentation promise more than the code does?

The [security model](./security.md) lists the attacks that were considered, with the test of each. An attack that is not
in that table is the most useful thing that you can find.

## What you can run

```bash
git clone https://github.com/akkuea/akkuea-safer
cd akkuea-safer
bun install
bun test packages/actions
bun run judge
```

You need [Bun](https://bun.com) 1.4 or later. `bun run judge` opens loans on testnet, tries to steal with
their signatures, and takes about five minutes. It needs no wallet and no money.

## How to write it down

A flaw that could cost somebody money goes through
[private reporting](https://github.com/akkuea/akkuea-safer/security/advisories/new), never through a public issue.

For everything else, and also if you found nothing, open
[an issue](https://github.com/akkuea/akkuea-safer/issues/new) with this:

```text
Commit that I read:
Files that I read:
What I ran, and what came out:
What I found, the worst first:
What I did not look at:
How I know the people of this project, if I do:
Tools that helped me, AI included:
```

The last three lines matter as much as the findings. They tell the next reader how far to trust the review.
