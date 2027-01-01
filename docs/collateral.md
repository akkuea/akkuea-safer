---
title: 'Repaying without money in the wallet'
description: 'What we tried on testnet so that a safety net can repay from the loan itself: selling collateral in an exchange, which is not safe to sign in advance, and a reserve inside the loan, which is.'
---

A safety net pays from the wallet, so the money has to wait there. Could the loan pay for itself? We tried two ways on testnet
on 1 January 2027, with the protocols' own calls and no contract of ours. **Safer does not do either yet.** This page is what came out.

|                                   | Selling collateral in an exchange       | A reserve inside the loan                     |
| --------------------------------- | --------------------------------------- | --------------------------------------------- |
| Where                             | XOXNO                                   | XOXNO and Blend                               |
| What the borrower prepares        | Nothing                                 | Adds some of what they owe as collateral      |
| Money in the wallet               | None                                    | None                                          |
| Works when they sign and send now | Yes                                     | Yes                                           |
| **Signed in advance**             | It works, and **we would not offer it** | It works, and nobody can gain from sending it |

## Selling collateral in an exchange

XOXNO has a call that takes collateral out, sells it through its own router and repays, all in one transaction:
`repay_debt_with_collateral`. It took a practice loan from a health of 1.3002 to 1.6864 on testnet, where the prices in the
exchanges mean nothing. Signed in advance and sent by a stranger, it worked too.

The trouble is the price. The contract asks for none. The only protection is the least amount that the route accepts, and that is
fixed on the day of the signature:

- **Set it near today's price, and it fails in a fall.** The router refuses to sell for less, and that is the moment when it
  was needed.
- **Set it low enough for a fall, and somebody can take the difference.** Stellar checks the signature and not the health of the
  loan. So whoever has the net can send it on a good day, after moving the price in that exchange, and the borrower sells at the
  lowest price that they signed.
- **The route is fixed too.** An exchange can lose its money in the weeks that a net lasts.

We reasoned this from the code, and did not try to take money that way. A contract that reads the price at that moment would solve it, and Safer has no contracts of its own, on purpose. What does work
is to do it **now**: an alert arrives, and the borrower signs a sale at the price of that minute.

## A reserve inside the loan

The borrower adds some of what they owe to the same loan, as collateral. A loan in USDC gets a reserve of USDC. Later, the
protocol crosses one out against the other. Nothing is sold, so there is no price to get wrong.

| On testnet, from an empty wallet    | Health before | Health after |
| ----------------------------------- | ------------- | ------------ |
| XOXNO, `repay_debt_with_collateral` | 1.0999        | 1.2843       |
| Blend, `submit_with_allowance`      | 1.0450        | 1.1875       |

Each was signed first, then the loan fell, and then a stranger sent it. Stellar refused it a second time. It took no payment from
the wallet, which held nothing of that asset.

- **It earns interest while it waits**, and counts for health.
- **It is part of the loan.** If the loan is liquidated anyway, the reserve can go too. In the wallet, it would not.
- **Sent early, it does no harm:** the debt goes down by what the reserve does.
- **On XOXNO it has to be large enough.** By its code, which we read and did not try, it refuses the whole payment when the loan
  ends above what it may borrow. For XLM on testnet that is a health of about 1.10. A payment from the wallet has no such rule.
- **On Blend it has to be the call that moves only the difference.** The usual one takes the money from the wallet first, and
  then gives it back.

## Repeat it

`bun run verify:collateral` does all of this on testnet. [A run on GitHub](https://github.com/akkuea/akkuea-safer/actions/runs/53068571384) shows
the transactions. Whether the assets of a loan on mainnet can be both collateral and debt is a setting of each market, and we have not
looked at all of them.
