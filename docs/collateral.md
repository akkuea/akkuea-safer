---
title: 'Paying with the loan itself'
sidebarTitle: 'With the loan itself'
description: 'A safety net that pays with collateral of the asset that a loan owes, so the wallet can be empty. Who it is for, what it costs, when a protocol refuses it, and the way through an exchange that we tried and do not offer.'
---

A safety net pays from the wallet, so the money has to wait there. A loan that holds some of what it owes as collateral can
also pay with that. The protocol crosses one out against the other: nothing is sold, and the wallet can be empty.

**It works on testnet only**, on XOXNO and on Blend v2.1, like every safety net.

| On testnet, on 1 January 2027 | Health at the fall | After the net | The transaction                                                                                                            |
| ----------------------------- | ------------------ | ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| XOXNO                         | 1.0999             | 1.1921        | [`75c38f5a…`](https://stellar.expert/explorer/testnet/tx/75c38f5abde4e1a1929fdc08aab1fa05221d4a1a8fa944fa34cb21b03f089f46) |
| Blend                         | 1.0450             | 1.1162        | [`87ce04a7…`](https://stellar.expert/explorer/testnet/tx/87ce04a738a2eac41f9a9cdff6b57f53ab46aac68bdb8ec5dd813bf980d017b2) |

Both wallets held nothing of what the loan owed. Somebody else sent each net, and a second time was refused.

## Who it is for

- **Loans that already hold what they owe.** Somebody who supplies USDC and XLM, and borrows USDC, has the money in the loan. The
  net brings the debt down with it, without a cent in the wallet.
- **Money that they may want back.** As collateral it earns interest and counts for health, and it can be taken out again
  while the loan is healthy.

**If they will not need it back, repaying today is better.** The same dollars lift health more as a repayment than as collateral, and the
debt stops costing interest. Safer says so before anybody signs.

## What it costs

- **It can be lost.** If the loan is liquidated anyway, that collateral can go too. In the wallet it would not.
- **It lifts health less than the same amount from the wallet**, because that collateral counted for health already.
- **The protocol has to lend on it.** On mainnet, on 1 January 2027, the same asset can be collateral and debt in the three markets of
  Blend v2.1. On XOXNO it can be in the main group (USDC, XLM, USDT0 and SolvBTC) and in the group of stablecoins (USDC, PYUSD and USDT0). In the
  groups for special collateral, what people borrow does not count as collateral. `bun run verify:reserves` reads it again.

## When a protocol refuses it

Whatever takes collateral out of a loan has to leave it within what the protocol would lend, and not only out of
liquidation. A payment from the wallet has no such rule.

- **On XOXNO** the two lines are apart: XLM on testnet counts for 75.12% in health, and XOXNO lends 68.47% on it. So a small
  payment is refused when health is already low. The more it pays, the lower health can be.
- **On Blend** they are a hair apart, so it works down to liquidation.

Safer works out the lowest health at which the protocol would still take it. It refuses to sign a net that would fail at its own
limit, and the page of the net shows that health when it is above 1. The sum is [`offset.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/core/src/offset.ts). It takes
the price of that one asset as it is today, because these loans fall when the other collateral does.

## What is signed

One call to the protocol, as always, and here with no transfer under it. Safer refuses one that has any.

| Protocol | The call                                                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| XOXNO    | `repay_debt_with_collateral`, with the same asset on both sides and no exchange                                               |
| Blend    | `submit_with_allowance`, with a repayment and a withdrawal of the same amount. It moves only the difference, which is nothing |

Blend's usual `submit` takes the repayment from the wallet first and gives it back after, so the wallet could not be empty. The other half of a net on Blend, [for once a
liquidation has begun](./safety-net.md#when-a-liquidation-has-begun-on-blend), works the same way. On 1 January 2027 a loan at 0.9999 [was being
liquidated](https://stellar.expert/explorer/testnet/tx/2b84e88bfb2fd337eec73031acb99a9874de06d9573e77495b064e1b52cb2b5b), paid by itself and [called that
off](https://stellar.expert/explorer/testnet/tx/bb86dab34e7a94b9c628278183a41f1a53691dd3bbddb5a0ae2efba5e8cde2b2), at a health of 1.0234.

## Use it

- **In the web app**, choose **The loan itself** under **What pays**. If the loan does not hold enough, one button adds it first.
- **With the package**, [`from: 'loan'`](./sdk-safety-nets.md#pay-with-the-loan-itself).
- **Watching it** is like watching any other. [Three ways](./watching.md). Version 0.1.3 of the command, and older ones, do not
  know this kind and say that it is no safety net.

## What we do not offer: selling other collateral

XOXNO can also take out one asset, sell it through an exchange and repay with what comes out. That works, now and signed in
advance, and we tried both on testnet. We do not offer it as a safety net, because of the price. The contract asks for none. The only
protection is the least amount that the route accepts, and that is fixed on the day of the signature:

- **Near the price of that day, it fails in a fall.** The exchange refuses to sell for less, just when it was needed.
- **Low enough for a fall, somebody can take the difference.** Stellar checks the signature and not the health of the
  loan. So whoever has the net could send it on a good day, after moving the price in that exchange. We reasoned this from
  the code, and did not try to take money that way.
- **The route is fixed too**, and an exchange can lose its money in the weeks that a net lasts.

A contract that reads the price at that moment would solve it, and [Safer has none](./decisions.md#12-a-signature-in-advance-instead-of-a-reserve-or-a-contract).

## Repeat it

`bun run verify:collateral` does all of this on testnet, with `--liquidation` for the one on Blend that had begun, and `bun run screens:own` does it in a browser. [A run on
GitHub](https://github.com/akkuea/akkuea-safer/actions/runs/53089823686) shows the transactions.
