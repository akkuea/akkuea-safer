---
title: 'Risks'
description: 'Everything that can go wrong for a borrower who trusts a number of Safer or a safety net, from late prices to an empty wallet, and why signing stays on testnet.'
---

## Reading a position (layer 1)

Safer never holds funds and never asks for a key. Its figures can still be wrong or late. They depend
on the protocol's oracle, which [lags a fast market by minutes](./verification.md#how-old-the-prices-are),
and on the server that answers our reads. The web app does not watch a loan while its page is closed.
Check the protocol's own interface before you act on a number.

## The safety net (layer 3, testnet only)

A safety net is one repayment that you sign in advance and that somebody sends when your health falls
below your limit. Nobody can use it for anything else, but it has limits of its own.

1. **You can still be liquidated.** The price can fall faster than the oracle updates, or your limit can
   be too close. The network, the protocol or whoever watches the loan can be down.
2. **Somebody has to watch.** A signature does nothing by itself. If nobody is looking when health falls,
   nothing happens. [Three ways to have somebody watch](./watching.md).
3. **The money must be in your wallet.** The net pays from there. If you spend it, or if your wallet falls
   below its minimum balance, the payment fails. If you signed a smaller amount too, that one goes instead when the wallet can pay it. One that [pays with the loan itself](./collateral.md) needs
   that collateral to stay in the loan. A liquidation can take it, and XOXNO refuses the payment if health is too low for it by then.
4. **The limit is a promise and not a rule of the network.** Stellar checks what is paid, to whom, from
   whom and until when. It does not check your health. So whoever holds the net could send it early. The
   worst that it can do is to repay your own debt sooner than you wanted, or, if you signed several amounts, with the smallest of them. The others are worthless after that.
5. **The amounts are fixed when you sign.** If your debt grows or prices fall further, they may not be enough. If
   you owe less by then, it pays what is left. Sign another one when your loan changes much.
6. **A liquidation can still win.** On Blend a net works after a liquidation has been opened, as long as nobody
   has finished it and the payment brings health above 1. If not, the contract refuses it, and your money stays in
   your wallet. On XOXNO a liquidation is a single transaction, so a net has to arrive before it.
7. **Cancelling it takes a transaction.** A net stops working when it is used, when it expires, or when you
   cancel it. To cancel, you sign the same number again on a payment of nothing, and that has to reach a
   ledger before anybody sends the net. Deleting your copy cancels nothing.
8. **Nobody pays you back.** Safer does not insure positions or refund losses.

It stays on testnet until somebody other than its author has reviewed it.
