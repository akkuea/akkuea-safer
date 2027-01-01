---
title: 'The web app'
description: 'Every page of safer.acachete.xyz with its address, what each one answers, and how to sign, watch, test and cancel a safety net there.'
---

The web app is at [safer.acachete.xyz](https://safer.acachete.xyz), in English and Spanish. On mainnet it only reads. What
signs, signs on testnet.

## The pages

Browsers do not send what follows the `#` when they load a page. The app then sends the address, or the safety net, to our
server in the body of a request. [What it keeps](./server.md#what-it-keeps).

| Address                 | What it is                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------- |
| `#/`                    | What Safer is, with an invented loan as a tower to play with                                    |
| `#/app`                 | Where the app starts: a place for an address, three things to try, and the nets of this browser |
| `#/demo`                | A whole rescue on testnet with one press                                                        |
| `#/practice`            | The same, one step at a time                                                                    |
| `#/practice/blend/1.23` | The same, with the protocol and the health of a real loan                                       |
| `#/at/8`                | The loans of an address or of an account number on XOXNO                                        |
| `#/at/8/xoxno-8`        | One loan                                                                                        |
| `#/at/8/tower`          | The loan that is nearest to liquidation, as a tower                                             |
| `#/at/8/scenario`       | What would happen to every loan if several prices moved                                         |
| `#/testnet/at/G…`       | The same pages for loans on testnet                                                             |
| `#/net/safer-net-1.…`   | One safety net, for whoever watches it. With a second one after a `/`, the two steps of a loan  |
| `#/example`             | Three invented loans                                                                            |
| `#/method`              | How each number is made                                                                         |

## A loan

The page of a loan says:

- **How far it is.** "XLM can fall 3.2% before liquidation starts". It picks the price that matters most. An asset that
  follows the dollar or the euro counts as four times farther away, because it barely moves.
- **How sure that is.** With a price more than an hour old, it says that it cannot tell how much room there is. For what
  follows a currency, that is a day. A loan under 5% away is very close, however old the price.
- **What waiting does.** How long until interest alone would bring it to liquidation if no price moved, with what a year
  adds to the debt and to the collateral at the rates of now. [How that is counted](./concepts.md#interest).
- **What would start a liquidation**, for each price that could.
- **What a liquidation would cost.** [How that is worked out](./liquidation-cost.md).
- **What a repayment or a deposit would change**, before making it.
- **How the number is made**, with each asset, its price and how old that is.
- **What the contract says**, with **Ask the contract**. On XOXNO it shows both health factors, with every digit. On Blend it
  asks the pool about the most that the loan can take out, and about one unit more.

On a mainnet loan, **Rehearse it** asks the contract whether it would take that payment today. It is a simulation.

![The web app on an invented loan: XLM can fall 3.2% before liquidation starts, and repaying 484 USDC would raise that to 33.3%](./images/loan.jpg)

The levels are in [`risk.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/client/risk.ts): under 5% away is very close, and under 15% is close.

## A safety net, step by step

1. Press **Practice**, and then **Open a practice loan** on XOXNO or on Blend. The browser makes a key for it. With the Varial
   extension, press **Use Varial** instead.
2. On the page of the loan, plan a repayment, and choose the limit and how long it lasts. Choose the health to go back to, and the
   amount follows. It can pay all at once, and then half when the wallet holds less, or [in two
   steps](./safety-net.md#in-two-steps). **The loan itself** pays [with its own collateral](./collateral.md), and then the wallet can be
   empty. Press **Sign it for later**.
3. The net gets a page of its own. While that page is open, it looks at the loan every 15 seconds.
4. **Try to steal** puts the signature on three other calls and shows how Stellar refuses each.
5. **Make it fall** takes collateral out until health is below the limit. The next look sends the net.
6. **Sign another like it** appears two days before a net ends, and after. The loan opens with the same limit and amount, to sign again.
   While the old one still works, both could pay.
7. **Cancel it** makes every copy worthless. **Copy the address** or **Copy the command** gives it to somebody else to watch.
8. At the end, **Repay the rest** gives the test money back, so that others can borrow it.

![The page of a safety net that just worked, on testnet: health fell to 1.0999, below the limit of 1.20, and 3.41 USDC went from the borrower's wallet to XOXNO. Safer sent it without any key](./images/net.jpg)

[How a safety net works](./safety-net.md).

### With a copy of a real loan

On the page of a loan on mainnet, press **Practise with a copy**. It opens a loan on testnet in the same protocol and with the same
health, so you see what a safety net does to one that is as close as yours. It is smaller, and always XLM against dollars,
because the test markets have little else. Below 1.15 the contracts open nothing, so a loan closer than that gets a copy at 1.15.
The real loan is only read.

## When there is no answer

It says so instead of guessing:

- A protocol does not accept its own price for an asset. Then it shows the amounts and no health factor.
- Stellar does not answer. Then the last numbers stay, with their age and a warning.
- There are no loans there. Then it names the reasons, such as a loan on Blend v2, which Safer does not read.
- An address has more than ten accounts on XOXNO. Then it says how many it left out.

## What it does not do

It does not watch a mainnet loan while its page is closed, and it sends no alerts. [The command does](./watching.md#follow-a-loan-on-mainnet-too). To build your own, see
[`safer.follow`](./sdk.md#look-again-and-again).

The code is in [`packages/web`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/README.md).
