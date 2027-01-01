<p align="center">
  <a href="https://safer.acachete.xyz"><img src="docs/favicon.svg" width="88" height="88" alt="The logo of Akkuea Safer: a tower of three steps on an orange line"></a>
</p>

<h1 align="center">Akkuea Safer</h1>

<p align="center">
  <strong>Know how far your loan on Stellar is from liquidation.<br>Sign today the repayment that can save it tomorrow.</strong>
</p>

<p align="center">
  <a href="https://github.com/akkuea/akkuea-safer/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/akkuea/akkuea-safer/ci.yml?branch=main&style=flat-square&label=checks&labelColor=0a0a0a" alt="State of the checks"></a>
  <a href="https://www.npmjs.com/package/@akkuea/safer"><img src="https://img.shields.io/npm/v/@akkuea/safer?style=flat-square&label=npm&labelColor=0a0a0a&color=ff3e00" alt="Version on npm"></a>
  <a href="https://akkuea.mintlify.site"><img src="https://img.shields.io/badge/docs-online-ff3e00?style=flat-square&labelColor=0a0a0a" alt="Documentation"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-ff3e00?style=flat-square&labelColor=0a0a0a" alt="License: Apache 2.0"></a>
</p>

<p align="center">
  <a href="https://safer.acachete.xyz"><strong>Open the app</strong></a> &nbsp;·&nbsp;
  <a href="https://safer.acachete.xyz/#/demo"><strong>Watch a live rescue</strong></a> &nbsp;·&nbsp;
  <a href="https://akkuea.mintlify.site"><strong>Documentation</strong></a> &nbsp;·&nbsp;
  <a href="#build-on-it"><strong>Use the package</strong></a>
</p>

<p align="center">
  <a href="https://safer.acachete.xyz">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/rescue-dark.gif">
      <img alt="A loan as a tower that stands in an orange sea, where liquidation starts. Its owner signs a safety net and the price crashes. The tower falls into the net, which repays 303.45 USDC of the debt, and it stands again. Liquidation starts at $0.0569 now, and it was $0.0794." src="docs/images/rescue-light.gif">
    </picture>
  </a>
</p>

<p align="center"><sub>The first page, with an invented loan. Open the app, paste an address, and the tower is yours.</sub></p>

If you borrow against your XLM and its price falls too far, anyone can sell part of it to pay your debt, and
keep a bonus out of your pocket. That is a liquidation, and it does not wait until you wake up.

Safer does two things about it, for loans on [XOXNO Lending](https://github.com/XOXNO/rs-lending-xlm) and
[Blend v2.1](https://docs.blend.capital):

- **It tells you how close you are**, in plain words, read straight from the contracts on mainnet: "XLM can
  fall 3.2%". No wallet to connect.
- **It lets you sign a safety net**, on testnet for now. That is one repayment, signed in advance. If your
  health falls below your limit, anyone who has it can send it, and all they can do with it is pay your debt. On
  Blend it still works after somebody has opened your liquidation, and calls it off.

**And others can build it in.** Both things are [one package](#build-on-it) that a wallet, a lending page or a bot can
install. Our web app is made of the same code.

You keep the loan, the money and the keys. **Safer has no smart contract of its own**, so there is nothing new
to trust with your funds.

> [!IMPORTANT]
> Safer has had no outside audit and has no users yet. Everything that signs stays on testnet until somebody other than
> its author has reviewed it. [What is not true yet](https://akkuea.mintlify.site/claims#not-true-yet).

## Contents

| Understand it                       | Check it                                                 | Use it                          |
| ----------------------------------- | -------------------------------------------------------- | ------------------------------- |
| [What Safer does](#what-safer-does) | [Check it yourself](#check-it-yourself)                  | [How to run](#how-to-run)       |
| [Who it is for](#who-it-is-for)     | [Rescues that happened](#rescues-that-happened)          | [Build on it](#build-on-it)     |
| [The safety net](#the-safety-net)   | [Can you trust the numbers?](#can-you-trust-the-numbers) | [Documentation](#documentation) |
| [How it works](#how-it-works)       | [What is finished](#what-is-finished)                    | [Contributing](#contributing)   |

## What Safer does

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/idea-dark.svg">
  <img alt="A loan has room above the line where liquidation starts. When the price falls, it loses room. If nobody acts, others sell the collateral. With Safer, the borrower sees it coming and repays or adds collateral in time." src="docs/diagrams/idea-light.svg">
</picture>

| 1. It says how close you are                                                                                                                           | 2. It lets you sign a safety net                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![The web app on an invented loan: XLM can fall 3.2% before liquidation starts, and repaying 484 USDC would raise that to 33.3%](docs/images/loan.jpg) | ![The page of a safety net that just worked, on testnet: health fell to 1.0999, below the limit of 1.20, and 3.41 USDC went from the borrower's wallet to XOXNO. Safer sent it without any key](docs/images/net.jpg) |
| On mainnet, with no wallet to connect                                                                                                                  | On testnet for now                                                                                                                                                                                                   |

### What it answers

| You ask                           | Safer says, for example                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| How close am I?                   | XLM can fall 3.2% before liquidation starts, at $0.1152                                 |
| What if the market falls 10%?     | Which of your loans falls first, and how much is left in the others                     |
| What fixes it?                    | Repay 484 USDC and XLM can fall 33.3%                                                   |
| What would a liquidation cost me? | What somebody would pay for you, what they would take, and the difference that you lose |
| What if I do nothing?             | How long until interest alone would bring it to liquidation, if no price moved          |
| Can I believe this number?        | How old each price is, and a button that asks the contract and shows both               |

### Who it is for

People with small loans, for whom paying a service makes little sense. On 29 December 2026 we read
37 loans with a debt on mainnet: half of the ones on Blend owed less than $756, and half of the ones on XOXNO less than
$29. In 10 of the 37 wallets there was already enough to lift health by a tenth or more with a safety net, and the
contracts would have taken it. One loan owes nearly all the debt, and that one can pay people to watch.
[The numbers](docs/verification.md#what-people-owe).

It is also for wallets and lending pages that want to give this to the users that they already have, with
[one package](#build-on-it). The web app is in English and Spanish.

## The safety net

Protecting a loan while you sleep usually costs trust. Either you move the loan into a contract that somebody
wrote, or you leave a key or a reserve with a service.

Stellar allows a third way. A signature there can cover one call to one contract, with exact amounts and a last
day, apart from any transaction. So you sign a repayment today, and somebody else can put it in a ledger next
week and pay the fee.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/net-dark.svg">
  <img alt="How a safety net works. The borrower signs one repayment and keeps the loan, the money and the keys. Anyone can hold the signature and look at the loan. When health falls below the limit, they send it. Stellar checks it, and XOXNO or Blend takes the payment from the wallet of the borrower. Stellar refuses another amount, another loan, a second use, a late one and a cancelled one." src="docs/diagrams/net-light.svg">
</picture>

|                                   | A safety net                                                                                                           |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Where your loan is                | Where you opened it, in your name                                                                                      |
| Who can move your money           | Only you, and this one payment to your own debt                                                                        |
| What a dishonest watcher can do   | Pay your debt sooner than you wanted, or only the smallest amount that you signed, which leaves the loan without a net |
| If you owe less by then           | It pays what is left, and the rest stays with you                                                                      |
| If a liquidation has begun        | On Blend, it repays and calls it off. On XOXNO there is no time for that                                               |
| If your wallet holds less by then | It pays a smaller amount, if you signed one too                                                                        |
| If you change your mind           | You cancel it, and every copy is worthless                                                                             |
| Who watches                       | Its page, a command, or [a schedule of your own](docs/watching.md)                                                     |

Do not take our word for it: on the page of a safety net, press **Try to steal**. It puts the signature on a payment
to another wallet, on a withdrawal of the collateral and on twice the amount, and shows how Stellar refuses each one.

### Why it also works late

Blend sells the collateral of a loan in an auction that takes minutes, and while it is
open refuses any plain repayment. But it takes a repayment that calls the auction off in the same call, if health
ends above 1. So on Blend you sign both, with one number. Stellar takes each number once, so only one of the two can ever pay.

### Why it can pay less

A payment that your wallet cannot make in full fails, and pays nothing. So you can sign smaller amounts too, all with that same number. Whoever watches sends the largest one that your wallet can pay, and at that moment all the others are worthless.

### Next to the other ways

|                                          | A safety net                | A bot or a service with a key | A smart contract that holds the loan |
| ---------------------------------------- | --------------------------- | ----------------------------- | ------------------------------------ |
| Code to trust with your money            | None that is new            | The service                   | The contract, and who can change it  |
| Move your loan first                     | No                          | No                            | Usually                              |
| The most that a dishonest operator takes | Nothing                     | What the key allows           | What the contract allows             |
| Checks your health on the network        | **No**                      | No                            | It can                               |
| Adapts the amount to what happens        | Among those that you signed | It can                        | It can                               |
| Works with no money in your wallet       | If the loan holds some      | If it holds a reserve         | It can sell collateral               |
| Lasts                                    | **29 days** at most         | Until you stop it             | Until you stop it                    |

Signing ahead is not our idea: others in this ecosystem use it so that lenders can leave in time. What we found
nowhere else, in the public projects that we read on 29 and 30 December 2026, is a borrower's own repayment, signed ahead
for the protocol's contract, with no contract added.

### Would it have helped?

We made up a loan a day through 2026, 333 in all, and followed each one for 28 days with the real prices of XLM on
Stellar. The safety net repays a quarter of the debt when health falls below 1.10. Of the 333:

| Health at the start | Could be liquidated | With a safety net | Never needed the money |
| ------------------- | ------------------- | ----------------- | ---------------------- |
| 1.20                | 134                 | 8                 | 101                    |
| 1.30                | 82                  | 0                 | 184                    |
| 1.50                | 21                  | 0                 | 274                    |

Looking every 6 hours was nearly as good as looking all the time. Repaying on the first day would have been just as
safe, or safer: what a safety net saves you is parting with the money before it is needed. These are made-up loans in
one bad year. [All the cases, and what they do not prove](docs/backtest.md), or `bun run backtest`.

### What it does not do

Stellar checks the payment and not your health, so your limit is a promise of whoever
watches. Somebody has to be watching, the money has to be in your wallet or
[in the loan itself](docs/collateral.md), and prices can fall faster than any of it. [All the risks](docs/risks.md).

It is on testnet until somebody other than its author has reviewed it. For a real loan, **Rehearse it** asks the
contract on mainnet whether it would take the repayment today. That is a simulation: nothing is signed or sent.

## Check it yourself

### In the browser, with one click

Open [the live rescue](https://safer.acachete.xyz/#/demo) and choose XOXNO or Blend. It
opens a loan on Stellar's test network with free test money, signs its safety net, tries to steal with that signature,
brings the loan down, and lets the net repay it. It takes less than a minute most times, needs no wallet, and links to each
transaction.

![The page of a live rescue that just ended: the tower of the loan stands again, and beside it are the six steps with their figures. A real loan with 400 XLM as collateral and 25.55 USDC owed, a net that pays 3.41 USDC below a health of 1.20, three attempts to steal that Stellar refused, a fall to 1.09, and a health of 1.26 after the net paid](docs/images/rescue.jpg)

### From the code, with one command

You need [Bun](https://bun.com) 1.4 or later. No account, no key, no wallet and no settings.

```bash
git clone https://github.com/akkuea/akkuea-safer
cd akkuea-safer
bun install
bun run judge --quick   # 24 claims, in three to four minutes
bun run judge           # one more: a liquidation called off. Interest has to do its work, so about five
```

It reads real loans on mainnet. On testnet it opens its own with free test money, makes them fall, and has two
watchers save them. Each claim gets a verdict, and a ledger or a transaction to look up. This is part of what it
prints:

```console
PASS  Our health factor equals the one of XOXNO, in all 18 decimals
PASS  A repayment signed in advance waits while the loan is healthy
PASS  A copy with anything changed is worth nothing
PASS  Health really falls: the borrower takes collateral out
PASS  Two watchers send it at once, and the loan is repaid once
PASS  The other loan, which nobody looked after, is still down there
PASS  A second signature with the same number calls off the liquidation and repays
```

Or run nothing: from 30 December 2026 to 31 January 2027,
[GitHub does it](https://github.com/akkuea/akkuea-safer/actions/workflows/watcher.yml) again and again, on testnet, with loans of its own. Every run is there, with its transactions.

## Rescues that happened

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/rescue-dark.svg">
  <img alt="Two rescues that happened on testnet. On the left, two equal loans fall from a health of 1.30 to 1.045. The one with a safety net goes back up to 1.39, and the other stays down. On the right, interest brings a loan below 1 and somebody opens its liquidation. A second signature in its safety net repays, calls that off, and health goes up to 1.15." src="docs/diagrams/rescue-light.svg">
</picture>

Both happened on testnet, on Blend's own contract. One run of `bun run judge`, on 29 December 2026, left these on testnet:

| What happened                                                  | On XOXNO                                                                                                                             | On Blend                                                                                                                             |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| The loan opened, with a health of 1.30                         | [`ebeb801f…`](https://stellar.expert/explorer/testnet/tx/ebeb801fdae5492a13f552089893464ae85bd853a63cbf14d05233fed37e43a6)           | [`59537631…`](https://stellar.expert/explorer/testnet/tx/59537631815f2f87a68e474ecd66c8321b2ec0705e2d806aa7dabde3f9950a8e)           |
| Its owner took collateral out, and health fell below the limit | [`693ac7f5…`](https://stellar.expert/explorer/testnet/tx/693ac7f5ad7b5260d43196093d437d5e3f30be7cae4c3474aa8f95a478cb836e) to 1.0999 | [`3a0fbe70…`](https://stellar.expert/explorer/testnet/tx/3a0fbe70e697e80301668e00e13d2d52521a15f718e0927f1bebb2341f2cb141) to 1.0450 |
| A stranger sent the safety net                                 | [`d3a6df72…`](https://stellar.expert/explorer/testnet/tx/d3a6df72d58f7bc1fb0445a05b0d37943fcfd79f74aeeac420987c574c7a928c) to 1.4666 | [`00baab5a…`](https://stellar.expert/explorer/testnet/tx/00baab5a207fcf427ad3d5c6a68366515f877fb7bb689a3a3179e7c37fa7bca6) to 1.3933 |
| An equal loan without one fell, and stayed there               | [`1675090d…`](https://stellar.expert/explorer/testnet/tx/1675090d2efa1dfa94ba9ee825fe8a94e6bcc4c3443da91b295210b27fc829d9)           | [`51dda24a…`](https://stellar.expert/explorer/testnet/tx/51dda24af916a0ffae0772a9c09864cbcbf1738ac430e3026e38142da68a6bc6)           |
| The owner of another cancelled it                              | [`2fb77c8e…`](https://stellar.expert/explorer/testnet/tx/2fb77c8e51659214af981922b90596b0213fa32ba1cde3a15d27191cadc8b3ea)           | [`e6a977f3…`](https://stellar.expert/explorer/testnet/tx/e6a977f3ea5b930b01776acbe0be009f5dd866163afb9a305d14d90b4680dc2b)           |

And on Blend, too late for an ordinary repayment:

1. A loan borrowed the most that Blend lends: [`ce9b1a76…`](https://stellar.expert/explorer/testnet/tx/ce9b1a762ad7489b46173585f1cda89bb40ca92ccbe9187a0d095e51d91efd15)
2. In 216 seconds, interest alone brought its health to 0.999999, and somebody opened its liquidation:
   [`559b09db…`](https://stellar.expert/explorer/testnet/tx/559b09db739cd88510b07145da2cd81e3bebafce360c78cd9dfc007571ec040c)
3. A stranger sent the safety net, which called it off, and health was 1.1539:
   [`14429924…`](https://stellar.expert/explorer/testnet/tx/14429924d63670a33ea7cf11a77450034140959bec6118d6bdab42606f932efc)

Nobody can move a price on testnet. So these loans fell because collateral was taken out, or because of interest.

Testnet is erased from time to time. So the six transactions of these rescues are also
[in this repository](packages/verify/src/evidence.json), and `bun run evidence` checks them without a network: that
they are the ones above, that the borrower signed the repayment, and that somebody else sent it. That Stellar took them, and when, is what its
server said that day, and Stellar does not sign that.

## How to run

It is online at [safer.acachete.xyz](https://safer.acachete.xyz). To run your own, you need [Bun](https://bun.com) 1.4 or later, and nothing else.

```bash
git clone https://github.com/akkuea/akkuea-safer
cd akkuea-safer
bun start          # installs, then serves http://localhost:3000 with live mainnet loans
```

Then, in three steps:

1. Press **Watch a real rescue**. One click does all of it on testnet, on a loan of your own, with a key that your
   browser makes.
2. To do each step yourself, press **Practice**. Open a loan, sign its safety net, press **Try to steal**, and then
   **Make it fall**. A bar at the top says which step comes next. From the page of a real loan, **Practise with a copy** opens
   one that is as near to liquidation.
3. Press **Look up** and enter a number, such as `8`. Each one is a real account on XOXNO, read from mainnet
   as you look. Press **Ask the contract** at the end of the page to see its health factor next to ours.
   When XOXNO does not accept its own price for something in an account, there is no health factor, and Safer says so
   instead of guessing. **Open the example** always has one.

There is a command too. `bun safer xoxno 8 --network mainnet` says the same about a loan,
`bun safer blend <address>` does it for Blend, and `bun safer watch <safety net>` watches one.
`bun safer follow G… --network mainnet` looks at every loan of an address again each minute, and writes to you alone, [through Telegram](docs/watching.md#to-you-alone-with-telegram), when the health of one is low.

Nothing needs a setting. [The ones there are](packages/web/README.md#settings).

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/system-dark.svg">
  <img alt="The browser sends an address to the Safer server. The server reads the contracts of XOXNO and Blend through four public Stellar servers, in order, and answers with every figure." src="docs/diagrams/system-light.svg">
</picture>

Your browser sends an address. Safer asks both protocols what it holds and owes, and at what prices and rules each
contract counts it. The math repeats what the contract does, in whole numbers and with the same rounding, and works out
what the contract does not say: how far each price can move, and what would fix it. To sign, on testnet, the server
prepares the call and the browser signs it. Keys never leave the browser, there is no database, and nobody's address or
safety net is stored or logged.

### Every figure of a loan is from the same moment

Stellar closes a ledger about every five seconds. An amount from one ledger and a price from the next can
make a loan look safe when it is not. So Safer accepts a loan only when every answer comes from one ledger,
even if a server fails halfway and [another one](docs/rpc.md) has to finish.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/ledger-dark.svg">
  <img alt="Safer reads a loan at ledger 100. Halfway, the first server fails, and the second answers the same question. Its answer is also about ledger 100, so it counts. An answer about ledger 101 would make the read start over." src="docs/diagrams/ledger-light.svg">
</picture>

### The contracts

They belong to XOXNO and Blend, not to us. On testnet, where Safer pays:
[`CCXRWJ6S…`](https://stellar.expert/explorer/testnet/contract/CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3)
of XOXNO, and
[`CB3447A4…`](https://stellar.expert/explorer/testnet/contract/CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q)
of Blend. [All four](docs/verification.md#the-contracts-that-it-uses).

## Can you trust the numbers?

A health factor that is almost right is wrong, because the last digits decide who is liquidated. So we
compare Safer with the contracts themselves, on loans that people really have.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/proof-dark.svg">
  <img alt="How Safer is checked. XOXNO publishes a health factor, and ours has to equal it in all 18 decimals. Blend publishes none, so we predict the most that somebody can borrow: the pool has to allow that amount and refuse one unit more." src="docs/diagrams/proof-light.svg">
</picture>

The 37 loans that we found on mainnet on 29 December 2026 all matched, and so did 40 on testnet.
[The results, and what they do not prove](docs/verification.md).

Repeat it for one loan with **Ask the contract** in the web app, in about a second, or for all of them with
`bun run verify --network mainnet --sample all`. The report names the ledgers, so that you can look them up.

### All that we checked, and how to repeat it

| We say                                                     | What we found                                                                                               | Repeat it                                       |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Our numbers are the ones of the contracts                  | All 37 loans with a debt that we found on mainnet matched, and 40 on testnet, on 29 December 2026           | `bun run verify --network mainnet --sample all` |
| A net repays its loan, and a changed copy is worth nothing | 25 claims, each with a ledger or a transaction to look up                                                   | `bun run judge`                                 |
| It would have helped in 2026                               | Of 333 made-up loans that start at a health of 1.30, 82 could be liquidated without a net and none with one | `bun run backtest`                              |
| The tests notice mistakes                                  | 452 of the 460 that we make on purpose in the code that decides a payment                                   | `bun run mutants`                               |

It is made of [small packages](CONTRIBUTING.md#the-packages), and of no other library than Stellar's own.
`bun run check` runs the format, the linter, the types and over 800 tests, offline and in half a minute. CI runs the same command on every commit to `main`. And `bun run mutants` makes 460 mistakes on purpose in the code that decides a payment: the tests notice 452, and [we say why not the other 8](docs/verification.md#mistakes-made-on-purpose).

## Build on it

Everything above is in one package, `@akkuea/safer`, and our web app is made of the same code. A wallet, a
lending page or a bot can do the same with a few lines, without our server, our design or a key of ours.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/packages-dark.svg">
  <img alt="One package between the protocols and whoever builds. On top, a wallet, a lending page or a bot of somebody else, and the web app and the command of Safer. All of them use the package called @akkuea/safer: it reads loans, says how far they are from liquidation, and signs and watches safety nets. Under it are the contracts of XOXNO and Blend, which nobody had to change." src="docs/diagrams/packages-light.svg">
</picture>

```bash
npm install @akkuea/safer
```

Say how close a loan is, on mainnet or on testnet:

```ts
import { createSafer, riskOf } from '@akkuea/safer';

const { loans } = await createSafer({ network: 'testnet' }).loansOf(wallet.address);
const loan = loans[0];
if (loan?.status !== 'valued') throw new Error('there is no loan to read');

const { health, moves } = riskOf(loan); // moves[0] is the shortest way to a liquidation
```

And let its owner sign a safety net, on testnet:

```ts
import { createNets, parseWad, shareOf } from '@akkuea/safer';

const debt = loan.position.debt[0];
if (!debt) throw new Error('nothing is owed');

const nets = createNets();
const net = await nets.sign(wallet, {
  loan,
  market: debt.market,
  amount: shareOf(debt.amount, 25), // a quarter of the debt
  limit: parseWad('1.20'),
});
for await (const look of nets.watch(net)) console.log(look.state);
```

`wallet` is an address and the `signAuthEntry` that wallets on Stellar share,
[SEP-43](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0043.md). A safety net is a line of text
with [a written format](docs/net-format.md), so whoever watches does not need our code either.

### Check that it installs

Do not take our word for it. This packs the package as npm gets it,
installs that file with npm in a new folder outside this repository, and uses it from there to read a loan on mainnet and
to rescue one on each protocol on testnet:

```bash
bun run try
```

`bun run try --published` does the same with the version that npm serves. You need Node.js 22.18 or later for both. [The package](packages/sdk/README.md) and
[two programs that use it](examples/README.md) have the rest.

## What is finished

The first commit of this repository is from 25 December 2026.

| Part                                                                                               | State                                                                                                                                 |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Loans on XOXNO and Blend v2.1, read from the contracts                                             | Works on mainnet and testnet                                                                                                          |
| Distance to liquidation, scenarios and plans                                                       | Works, checked against the contracts                                                                                                  |
| Paying, and signing, sending and cancelling a net                                                  | Works on testnet, on both protocols                                                                                                   |
| Paying a smaller amount when the wallet holds less                                                 | Works on testnet, on both protocols                                                                                                   |
| [Starting from the health to go back to, and paying in two steps](docs/safety-net.md#in-two-steps) | Works on testnet, on both protocols                                                                                                   |
| [Paying with collateral of the loan itself](docs/collateral.md), and an empty wallet               | Works on testnet, on both protocols                                                                                                   |
| [Practising with a copy of a real loan](docs/web-app.md#with-a-copy-of-a-real-loan)                | Works on testnet: the same protocol and health, with a smaller amount                                                                 |
| Calling off a liquidation that has begun                                                           | Works on testnet, on Blend. XOXNO liquidates at once                                                                                  |
| Rehearsing a payment of a real loan                                                                | Works on mainnet, as a simulation                                                                                                     |
| The package for others, `@akkuea/safer`                                                            | On npm. Works in Node.js and in a browser                                                                                             |
| Watching while you are away                                                                        | Works for safety nets, with a command or [a schedule of yours](docs/watching.md)                                                      |
| [Alerts](docs/watching.md#follow-a-loan-on-mainnet-too) when health is low                         | Work from the command, for every loan of an address, on mainnet too. Tried with ntfy and with Telegram. Not yet with Discord or Slack |
| [What interest alone does](docs/concepts.md#interest)                                              | Works. The rates agree with what both contracts added in a minute, on mainnet                                                         |
| What a liquidation would cost                                                                      | Works. Blend's agrees with three real auctions, XOXNO's with no real one yet                                                          |
| Four public servers, each behind the other                                                         | Works, [measured](docs/rpc.md) on 29 December 2026                                                                                    |
| Signing with the Varial extension                                                                  | Written from its source, and not tried with the extension itself                                                                      |
| Signing on mainnet                                                                                 | Not open, until a second person reviews the code                                                                                      |
| An outside audit, and users                                                                        | None yet                                                                                                                              |

## Documentation

Everything here has a longer explanation at **[akkuea.mintlify.site](https://akkuea.mintlify.site)**, with a search. The same pages are in
[`docs`](docs/index.md).

| You want to                | Read                                                                                                                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Get started                | [Quickstart](https://akkuea.mintlify.site/quickstart) · [Concepts](https://akkuea.mintlify.site/concepts) · [Questions](https://akkuea.mintlify.site/faq)                               |
| Use the app                | [The web app](https://akkuea.mintlify.site/web-app) · [The command line](https://akkuea.mintlify.site/command-line)                                                                     |
| Build on it                | [Read loans](https://akkuea.mintlify.site/sdk) · [Safety nets](https://akkuea.mintlify.site/sdk-safety-nets) · [The text of a net](https://akkuea.mintlify.site/net-format)             |
| Know how it works          | [Architecture](https://akkuea.mintlify.site/architecture) · [How health is computed](https://akkuea.mintlify.site/health-factor) · [Decisions](https://akkuea.mintlify.site/decisions)  |
| Judge its safety           | [Security model](https://akkuea.mintlify.site/security) · [Risks](https://akkuea.mintlify.site/risks)                                                                                   |
| Check the proof            | [Claims and proof](https://akkuea.mintlify.site/claims) · [Verification](https://akkuea.mintlify.site/verification) · [A year of prices](https://akkuea.mintlify.site/backtest)         |
| Run or watch it for others | [The server](https://akkuea.mintlify.site/server) · [Who watches a safety net](https://akkuea.mintlify.site/watching) · [The Stellar servers it asks](https://akkuea.mintlify.site/rpc) |

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the rules of the code, and [Development](https://akkuea.mintlify.site/development) to set it up. To report
a vulnerability, follow the [security policy](SECURITY.md).

## License

[Apache 2.0](LICENSE). The contracts of XOXNO and Blend belong to them, and Safer is not affiliated with either.
