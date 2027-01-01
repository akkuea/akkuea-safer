---
title: 'Claims and proof'
description: 'What Safer says about itself, one claim at a time, each with the test, transaction or command that proves it and with what it does not prove. Ends with what is not true yet.'
---

Each claim has the same three parts: where the proof is, how to repeat it, and what it does not show. Names in quotes are
the ones that `bun run judge` prints. Names in `code` are tests, in the file that they link to.

`bun run judge` checks 25 claims against Stellar itself, in about five minutes. [How to run it](./quickstart.md#3-check-the-claims-yourself).

## The numbers

### Our health factor equals XOXNO's, in all 18 decimals

- **Proof:** 25 of 25 loans on mainnet on 29 December 2026, and 40 of 40 earlier ones on both networks.
  [The table, with ledgers](./verification.md#results). Offline, recorded accounts in
  [`account.test.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/xoxno/test/account.test.ts).
- **Repeat it:** `bun run judge`, "Our health factor equals the one of XOXNO, in all 18 decimals". Or **Ask the contract** in
  the web app, on the page of a loan.
- **It does not show:** a loan with a health under 1, because none was found.

### On Blend, we predict the most that a loan can take out, to the last unit

- **Proof:** 12 of 12 loans on mainnet on 29 December 2026. The pool allowed our figure and refused one unit more. Also
  [`matches the contract's own test vector to the last digit`](https://github.com/akkuea/akkuea-safer/blob/main/packages/blend/test/account.test.ts).
- **Repeat it:** `bun run judge`, "Blend lends exactly what we predict, and refuses one unit more".
- **It does not show:** borrowers who had not used the pool for a week.
  [Who was left out](./verification.md#what-people-owe).

### Every amount and price of a loan is from one ledger

- **Proof:** [`starts over when a ledger closes midway`](https://github.com/akkuea/akkuea-safer/blob/main/packages/soroban/test/snapshot.test.ts) and
  [`ignores a refusal that belongs to a later ledger`](https://github.com/akkuea/akkuea-safer/blob/main/packages/soroban/test/snapshot.test.ts). The code is
  [`snapshot.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/soroban/src/snapshot.ts).
- **Repeat it:** `bun test packages/soroban`.
- **It does not cover:** settings that rarely change, such as the oracle of a pool or the rules of a liquidation on XOXNO,
  which the web app and the package remember for five minutes.

### A loan is still read when a server dies halfway

- **Proof:** [`finds the same loans wherever in the read the first server goes away`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/test/fallback.test.ts)
  cuts it off at every single call. [Measured on the real servers](./rpc.md#whether-one-can-stand-in-for-another).
- **Repeat it:** `bun run judge`, "A loan is still read when the first server dies halfway".

## The safety net

All of this is on testnet.

### Somebody who is not the borrower can send it, with no key of theirs

- **Proof:** on Blend [`00baab5a…`](https://stellar.expert/explorer/testnet/tx/00baab5a207fcf427ad3d5c6a68366515f877fb7bb689a3a3179e7c37fa7bca6),
  and on XOXNO [`d3a6df72…`](https://stellar.expert/explorer/testnet/tx/d3a6df72d58f7bc1fb0445a05b0d37943fcfd79f74aeeac420987c574c7a928c).
  Both transactions are saved in [`evidence.json`](https://github.com/akkuea/akkuea-safer/blob/main/packages/verify/src/evidence.json).
- **Repeat it:** `bun run evidence` checks without a network that the borrower signed the repayment and that somebody else
  sent it. `bun run judge`, "Two watchers send it at once, and the loan is repaid once", does it again.
- **It does not show:** a net on mainnet. Safer cannot make one there.

### It can do nothing but pay that debt

- **Proof:** [`is nothing but one repayment, so it refuses`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/net.test.ts), and Stellar's own answer
  to the signature on other calls, `Error(Auth, InvalidAction)`. [Every attack that we tried](./security.md#attacks-on-a-safety-net).
- **Repeat it:** `bun run judge`, "A copy with anything changed is worth nothing". Or **Try to steal** in the web app.
- **It does not show:** that it cannot be sent early. It can. [Why](./risks.md#the-safety-net-layer-3-testnet-only).

### It pays once, expires, and can be cancelled

- **Proof:** [`sends a net once, from an account that is not the borrower`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/testnet.test.ts) and
  [`cancels a net with the number in its signature`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/testnet.test.ts).
- **Repeat it:** `bun run judge`, "Nobody can use it again", "One that expired is worth nothing" and "Its owner can cancel
  one, and then nobody can send it".

### On Blend, it calls off a liquidation that has begun

- **Proof:** opened in [`559b09db…`](https://stellar.expert/explorer/testnet/tx/559b09db739cd88510b07145da2cd81e3bebafce360c78cd9dfc007571ec040c)
  and called off in [`14429924…`](https://stellar.expert/explorer/testnet/tx/14429924d63670a33ea7cf11a77450034140959bec6118d6bdab42606f932efc).
  Health went from 0.999999 to 1.1539.
- **Repeat it:** `bun run judge` without `--quick`, "A second signature with the same number calls off the liquidation and repays".
- **It does not show:** a fast fall of the market. Nobody can move a price on testnet, so interest did it.

### It pays a smaller amount when the wallet holds less

- **Proof:** [`has smaller amounts under the same number, and only one of them ever works`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/testnet.test.ts).
- **Repeat it:** `bun run judge`, "If the wallet holds less by then, the smaller amount that was signed goes".

### A loan can pay with collateral of its own, and an empty wallet

- **Proof:** on testnet, on 1 January 2027, for XOXNO in
  [`75c38f5a…`](https://stellar.expert/explorer/testnet/tx/75c38f5abde4e1a1929fdc08aab1fa05221d4a1a8fa944fa34cb21b03f089f46) and for Blend in
  [`87ce04a7…`](https://stellar.expert/explorer/testnet/tx/87ce04a738a2eac41f9a9cdff6b57f53ab46aac68bdb8ec5dd813bf980d017b2).
- **Repeat it:** `bun run verify:collateral`, in a minute or two.
- **It does not show:** that it is the best use of that money. [Repaying today lifts health more](./collateral.md#who-it-is-for).

### It would have helped in 2026

- **Proof:** of 333 made-up loans with a health of 1.30, 82 could have been liquidated within 28 days. With a net that pays a
  quarter of the debt below 1.10, none could. [Every case](./backtest.md).
- **Repeat it:** `bun run backtest`, without a network. The prices are in [`xlm.json`](https://github.com/akkuea/akkuea-safer/blob/main/packages/verify/data/xlm.json).
- **It does not show:** real people, real watchers or another year. Repaying on the first day was just as safe, or safer.

## How it is built

### There is no contract of ours

- **Proof:** the repository has no contract code. The lending contracts that it calls belong to XOXNO and Blend, and
  [are listed](./verification.md#the-contracts-that-it-uses).
- **Repeat it:** `git ls-files '*.rs' '*.wasm'` prints nothing.

### Nothing signs or sends on mainnet

- **Proof:** only [`testnet.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/testnet.ts) sends. It takes `networks.testnet` and has no option for
  another. In the web app, [`nothing asks for a signature on mainnet`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/test/pages.test.ts).
- **Repeat it:** `grep -rn sendTransaction packages/*/src` finds that file and no other.

### The addresses that people look up are not kept

- **Proof:** [`takes questions only in a body, which no log keeps`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/test/app.test.ts), and the log in
  [`service.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/server/service.ts), which has only the time, the kind of an error and which Stellar server failed.
- **It does not show:** what the public Stellar servers keep. They see the address that our server asks about.

### The package works for somebody who only has the package

- **Proof:** CI packs it, installs that file with npm in a new folder and checks the types of the examples, on
  every commit to `main`: the job `package` in [`ci.yml`](https://github.com/akkuea/akkuea-safer/blob/main/.github/workflows/ci.yml).
  And [the last job of every release](https://github.com/akkuea/akkuea-safer/actions/workflows/publish.yml) installs the
  version that npm serves, and rescues a loan on each protocol with it.
- **Repeat it:** `bun run try` also reads a loan on mainnet and rescues one on each protocol, from outside.

### The tests notice mistakes

- **Proof:** of 460 mistakes made on purpose in the code that decides a payment, the tests notice 452. The other 8 change
  nothing that anybody could see. [Each one, and why](./verification.md#mistakes-made-on-purpose).
- **Repeat it:** `bun run mutants`.
- **It does not show:** the web app, or what talks to the network, which are left out of that count.

### It tells you when health is low

- **Proof:** on testnet, the command wrote to a phone's address before the limit and when the net paid, on both protocols. [The run](./verification.md#the-alerts).
- **Repeat it:** `bun run verify:alerts`.
- **It does not show:** a rescue on Blend told through Telegram, which was tried on XOXNO, or Discord and Slack, which nobody has tried. Nor that a message comes in time: somebody has to
  keep the command running.

### It goes on working

- **Proof:** a [workflow on GitHub](https://github.com/akkuea/akkuea-safer/actions/workflows/watcher.yml) opens loans on testnet,
  makes them fall and saves them, from 30 December 2026 to 31 January 2027. Every run is public, the ones that failed too.
- **It does not show:** an exact rhythm. GitHub starts schedules late, and can skip one.

## Not true yet

- **No outside audit.** Nobody but its author has reviewed the code that signs.
- **No users**, and no safety net on a real loan.
- **No signing on mainnet.** It waits for that review.
- **No service that watches for you.** The command [writes to you](./watching.md#follow-a-loan-on-mainnet-too) when a loan gets close, on mainnet too, but only while somebody
  runs it. The web app sends nothing.
- **The Varial extension was not tried itself.** The code follows its source and is tested against a stand-in.
- **What a liquidation costs on XOXNO** has not been compared with a real one, because none was found.
- **Not every pool of Blend.** Safer reads Fixed v2.1 on mainnet, and [nothing of v2](./decisions.md#9-only-the-newest-version-of-blend).
- **No terms or privacy notice** on the web app yet.
