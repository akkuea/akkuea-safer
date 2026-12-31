---
title: 'Quickstart'
description: 'Four ways to try Safer, from one click in the browser to checking 25 claims against Stellar. None needs an account, a key, a wallet or real money.'
---

Pick one. Each says how long it takes and what it proves.

## 1. Watch a rescue, in the browser

Open [safer.acachete.xyz](https://safer.acachete.xyz) and press **Watch a real rescue**. One click does all of this on
Stellar's test network, in the contracts that XOXNO and Blend have there:

1. Opens a loan with free test money.
2. Signs a safety net for it.
3. Tries to steal with that signature, and shows how Stellar refuses.
4. Takes collateral out until health is below the limit.
5. Lets the safety net repay the loan.
6. Gives the test money back.

Each step that is a transaction links to it. [All that the web app does](./web-app.md).

![The page of a live rescue that just ended: the tower of the loan stands again, and beside it are the six steps with their figures. A real loan with 400 XLM as collateral and 25.55 USDC owed, a net that pays 3.41 USDC below a health of 1.20, three attempts to steal that Stellar refused, a fall to 1.09, and a health of 1.26 after the net paid](./images/rescue.jpg)

## 2. Look at a loan on mainnet

Press **Open the app** and paste a Stellar address, or the number of an account on XOXNO, such as `8`. It takes some
seconds and only reads. **Ask the contract**, at the end of the page of a loan, puts the contract's answer next to ours.

If you have none at hand, **Open the example** shows three invented loans.

## 3. Check the claims yourself

You need [Bun](https://bun.com) 1.4 or later.

```bash
git clone https://github.com/akkuea/akkuea-safer
cd akkuea-safer
bun install
bun run judge --quick
```

It reads real loans on mainnet, opens its own on testnet, makes them fall and has two watchers save them. Each claim
gets a `PASS` or a `FAIL`, with a ledger or a transaction to look up. It takes three to four minutes.

| Command                   | What it adds or leaves out                                        | Network             |
| ------------------------- | ----------------------------------------------------------------- | ------------------- |
| `bun run judge`           | Also a liquidation that is called off. About five minutes         | Mainnet and testnet |
| `bun run judge --testnet` | Reads nobody's loan                                               | Testnet             |
| `bun run evidence`        | Checks the rescues that the README shows, from saved transactions | None                |
| `bun run backtest`        | A year of real prices over 333 made-up loans                      | None                |

[Every claim, with its proof](./claims.md).

## 4. Run it on your computer

```bash
bun start      # installs, then serves http://localhost:3000 with live mainnet loans
```

No setting is needed. [The ones there are](./server.md#settings).

The command reads a loan too, and watches a safety net:

```bash
bun safer xoxno 8 --network mainnet
```

[All of the command](./command-line.md).

## Use it in your own program

```bash
npm install @akkuea/safer
```

[Read loans](./sdk.md), and then [let people sign a safety net](./sdk-safety-nets.md).
