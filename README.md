# Akkuea Safer

**See how far your loan on Stellar is from liquidation, and sign today the repayment that can save it tomorrow.**

[Check it yourself](#check-it-yourself) · [The safety net](#the-safety-net) ·
[How to run](#how-to-run) · [Build on it](#build-on-it) · [How it works](#how-it-works) · [Proof](#can-you-trust-the-numbers) ·
[What is finished](#what-is-finished)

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/rescue-dark.svg">
  <img alt="Two rescues that happened on testnet. On the left, two equal loans fall from a health of 1.30 to 1.045. The one with a safety net goes back up to 1.39, and the other stays down. On the right, interest brings a loan below 1 and somebody opens its liquidation. A second signature in its safety net repays, calls that off, and health goes up to 1.15." src="docs/diagrams/rescue-light.svg">
</picture>

Both happened on testnet, on Blend's own contract. [The transactions](#open-them-on-stellar).

## Check it yourself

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

Or run nothing: from 30 December 2026 to 1 January 2027 at 17:00 UTC,
[GitHub does it](https://github.com/akkuea/akkuea-safer/actions/workflows/watcher.yml) about four times a day, on
testnet, with loans of its own. Every run is there, with its transactions.

### Open them on Stellar

One run of that command, on 29 December 2026, left these on testnet:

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

|                                   | A safety net                                                             |
| --------------------------------- | ------------------------------------------------------------------------ |
| Where your loan is                | Where you opened it, in your name                                        |
| Who can move your money           | Only you, and this one payment to your own debt                          |
| What a dishonest watcher can do   | Pay your debt sooner than you wanted                                     |
| If you owe less by then           | It pays what is left, and the rest stays with you                        |
| If a liquidation has begun        | On Blend, it repays and calls it off. On XOXNO there is no time for that |
| If your wallet holds less by then | It pays a smaller amount, if you signed one too                          |
| If you change your mind           | You cancel it, and every copy is worthless                               |
| Who watches                       | Its page, a command, or [a schedule of your own](docs/watching.md)       |

Do not take our word for it: on the page of a safety net, press **Try to steal**. It puts the signature on a payment
to another wallet, on a withdrawal of the collateral and on twice the amount, and shows how Stellar refuses each one.

**Why it also works late.** Blend sells the collateral of a loan in an auction that takes minutes, and while it is
open refuses any plain repayment. But it takes a repayment that calls the auction off in the same call, if health
ends above 1. So on Blend you sign both, with one number. Stellar takes each number once, so only one of the two can ever pay.

**Why it can pay less.** A payment that your wallet cannot make in full fails, and pays nothing. So you can sign smaller amounts too, all with that same number. Whoever watches sends the largest one that your wallet can pay, and at that moment all the others are worthless.

### Next to the other ways

|                                          | A safety net                | A bot or a service with a key | A smart contract that holds the loan |
| ---------------------------------------- | --------------------------- | ----------------------------- | ------------------------------------ |
| Code to trust with your money            | None that is new            | The service                   | The contract, and who can change it  |
| Move your loan first                     | No                          | No                            | Usually                              |
| The most that a dishonest operator takes | Nothing                     | What the key allows           | What the contract allows             |
| Checks your health on the network        | **No**                      | No                            | It can                               |
| Adapts the amount to what happens        | Among those that you signed | It can                        | It can                               |
| Works with no money in your wallet       | **No**                      | If it holds a reserve         | It can sell collateral               |
| Lasts                                    | **29 days** at most         | Until you stop it             | Until you stop it                    |

Signing ahead is not our idea: others in this ecosystem use it so that lenders can leave in time. What we found
nowhere else, in the public projects that we read on 29 and 30 December 2026, is a borrower's own repayment, signed ahead
for the protocol's contract, with no contract added.

**Would it have helped?** We made up a loan a day through 2026, 333 in all, with a health of 1.30, and followed each one for 28 days with the real prices of XLM on Stellar. Without a safety net, 82 of the 333 could have been liquidated. With one that repays a quarter of the debt below 1.10, none. And in 184 of them the money never had to leave the wallet. From a health of 1.20 it saves 126 of 134. These are made-up loans in one bad year, with somebody always watching. [All the cases, and what they do not prove](docs/backtest.md), or `bun run backtest`.

**What it does not do.** Stellar checks the payment and not your health, so your limit is a promise of whoever
watches. Somebody has to be watching, the money has to be in your wallet, and prices can fall faster than any of
it. [All the risks](docs/risks.md).

![The page of a safety net that just worked, on testnet: health fell to 1.0450, below the limit of 1.20, and 14.70 USDC went from the borrower's wallet to Blend. Safer sent it without any key](docs/images/net.jpg)

It is on testnet until somebody other than its author has reviewed it. For a real loan, **Rehearse it** asks the
contract on mainnet whether it would take the repayment today. That is a simulation: nothing is signed or sent.

## What Safer answers

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/idea-dark.svg">
  <img alt="A loan has room above the line where liquidation starts. When the price falls, it loses room. If nobody acts, others sell the collateral. With Safer, the borrower sees it coming and repays or adds collateral in time." src="docs/diagrams/idea-light.svg">
</picture>

| You ask                           | Safer says, for example                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| How close am I?                   | XLM can fall 3.2% before liquidation starts, at $0.1152                                 |
| What if the market falls 10%?     | Which of your loans falls first, and how much is left in the others                     |
| What fixes it?                    | Repay 484 USDC and XLM can fall 33.3%                                                   |
| What would a liquidation cost me? | What somebody would pay for you, what they would take, and the difference that you lose |
| Can I believe this number?        | How old each price is, and a button that asks the contract and shows both               |

![The web app on an invented loan: XLM can fall 3.2% before liquidation starts, and repaying 484 USDC would raise that to 33.3%](docs/images/loan.jpg)

**Who it is for.** On 29 December 2026 we read 37 loans with a debt on mainnet: every one on XOXNO, and on Blend
those of the 12 borrowers who had used the pool in the last week. Those 12 owe 99.6% of its debt, because one of
them owes nearly all of it, and that one can pay people to watch. **By number they are a minority.** Blend keeps no
list, and most small borrowers there had not moved for a week. The small ones are who this is for: half of the 12
owe less than $756, and half of those on XOXNO less than $29. Paying for a service makes little sense at that size,
and a ratio such as "health 1.03" does not tell them whether that is a quiet week or ten bad minutes away.
[The numbers](docs/verification.md#what-people-owe).

**Who could use a safety net today.** We looked in the 37 wallets too, and asked the contracts whether they would
take the money. For 10 of the loans, what is already there would lift health by a tenth or more. That says who
could, and not who needs it: most of those 10 are far from liquidation. The other 27 would have to set money aside
first. [How we counted](docs/verification.md#who-could-use-a-safety-net-today).

It is also for wallets and lending pages that want to give this to the users that they already have, with
[one package](#build-on-it). The web app is in English and Spanish.

## How to run

You need [Bun](https://bun.com) 1.4 or later, and nothing else.

```bash
git clone https://github.com/akkuea/akkuea-safer
cd akkuea-safer
bun start          # installs, then serves http://localhost:3000 with live mainnet loans
```

Then, in three steps:

1. Press **Practice**, and open a loan on XOXNO or Blend with free test money. It takes three signatures, which
   your browser makes with a key of its own.
2. Under **Sign a safety net**, sign one. Then press **Make it fall**: you take collateral out until health is
   below your limit, and the safety net repays the loan while you look.
3. Go back to the start and look up a number, such as `3`. Each one is a real account on XOXNO, read from mainnet
   as you look. Press **Ask the contract** at the end of the page to see its health factor next to ours.

There is a command too. `bun safer xoxno 3 --network mainnet` says the same about a loan,
`bun safer blend <address>` does it for Blend, and `bun safer watch <safety net>` watches one.

<details>
<summary>Settings, all optional</summary>

| Variable               | What it does                                                           | Without it                          |
| ---------------------- | ---------------------------------------------------------------------- | ----------------------------------- |
| `SAFER_NETWORK`        | `mainnet` or `testnet`                                                 | `mainnet`                           |
| `SAFER_RPC_URL`        | A Stellar RPC server of yours, to ask first                            | [Four public ones](docs/rpc.md)     |
| `SAFER_RPC_PER_SECOND` | The most requests to send the first server every second                | 10 for yours, 20 for the public one |
| `SAFER_RPC_BACKUPS`    | `public` asks the public servers when yours fails, and `none` does not | `public`                            |
| `PORT`, `HOST`         | Where to listen                                                        | 3000, only this computer            |

</details>

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/system-dark.svg">
  <img alt="The browser sends an address to the Safer server. The server reads the contracts of XOXNO and Blend through four public Stellar servers, in order, and answers with every figure." src="docs/diagrams/system-light.svg">
</picture>

1. **Your browser** sends an address, and nothing that identifies you.
2. **Safer** asks both protocols for the loans of that address: what each one holds, owes, and at what
   prices and rules its contract counts it.
3. **The math** repeats what the contract does, in whole numbers and with the same rounding. From there it
   works out what the contract does not say: how far each price can move, and what would fix it.
4. **The pages** put it in words and draw it in layers. Moving a price is instant, because the browser has
   every digit.
5. **To sign**, on testnet, the server prepares the call and the browser signs it, with its own practice key or
   with the Varial wallet. Keys never leave the browser.

There is no database and no copy of the chain. Nobody's address or safety net is stored or logged.

### Every figure of a loan is from the same moment

Stellar closes a ledger about every five seconds. An amount from one ledger and a price from the next can
make a loan look safe when it is not. So Safer accepts a loan only when every answer comes from one ledger,
even if a server fails halfway and [another one](docs/rpc.md) has to finish.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/ledger-dark.svg">
  <img alt="Safer reads a loan at ledger 100. Halfway, the first server fails, and the second answers the same question. Its answer is also about ledger 100, so it counts. An answer about ledger 101 would make the read start over." src="docs/diagrams/ledger-light.svg">
</picture>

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

### The contracts that it uses

These belong to XOXNO and Blend, not to us. Safer reads all four, and pays only into the ones on testnet.

| Contract               | Network | Address                                                                                                                                                                 |
| ---------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| XOXNO, controller      | mainnet | [`CAUCMIN5KSXEVZ7NMXR3LZATGD5EFIEUI5XWTFLYRO2R5OTXI22WE5JX`](https://stellar.expert/explorer/public/contract/CAUCMIN5KSXEVZ7NMXR3LZATGD5EFIEUI5XWTFLYRO2R5OTXI22WE5JX)  |
| Blend, Fixed v2.1 pool | mainnet | [`CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO`](https://stellar.expert/explorer/public/contract/CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO)  |
| XOXNO, controller      | testnet | [`CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3`](https://stellar.expert/explorer/testnet/contract/CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3) |
| Blend, v2.1 pool       | testnet | [`CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q`](https://stellar.expert/explorer/testnet/contract/CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q) |

## What is finished

Everything here was made for this project after 14 December 2026. The first commit is from the 25th.

| Part                                                   | State                                                                            |
| ------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Loans on XOXNO and Blend v2.1, read from the contracts | Works on mainnet and testnet                                                     |
| Distance to liquidation, scenarios and plans           | Works, checked against the contracts                                             |
| Paying, and signing, sending and cancelling a net      | Works on testnet, on both protocols                                              |
| Paying a smaller amount when the wallet holds less     | Works on testnet, on both protocols                                              |
| Calling off a liquidation that has begun               | Works on testnet, on Blend. XOXNO liquidates at once                             |
| Rehearsing a payment of a real loan                    | Works on mainnet, as a simulation                                                |
| The package for others, `@akkuea/safer`                | Works from its file, in Node.js and in a browser. Not on npm yet                 |
| Watching while you are away                            | Works for safety nets, with a command or [a schedule of yours](docs/watching.md) |
| What a liquidation would cost                          | Works. Blend's agrees with three real auctions, XOXNO's with no real one yet     |
| Four public servers, each behind the other             | Works, [measured](docs/rpc.md) on 29 December 2026                               |
| Signing with the Varial extension                      | Written from its source, and not tried with the extension itself                 |
| Signing on mainnet                                     | Not open, until a second person reviews the code                                 |
| An outside audit, and users                            | None yet                                                                         |

## Build on it

Everything above is in one package, `@akkuea/safer`, and our web app is made of the same code. A wallet, a
lending page or a bot can do the same with a few lines, without our server, our design or a key of ours.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/packages-dark.svg">
  <img alt="One package between the protocols and whoever builds. On top, a wallet, a lending page or a bot of somebody else, and the web app and the command of Safer. All of them use the package called @akkuea/safer: it reads loans, says how far they are from liquidation, and signs and watches safety nets. Under it are the contracts of XOXNO and Blend, which nobody had to change." src="docs/diagrams/packages-light.svg">
</picture>

**Say how close a loan is**, on mainnet:

```ts
import { createSafer, parseWad, repaymentFor, riskOf } from '@akkuea/safer';

const { loans } = await createSafer().loansOf(address); // on XOXNO and Blend

for (const loan of loans) {
  if (loan.status !== 'valued') continue;
  const { health, moves } = riskOf(loan); // XLM falls 3.2%, say
  const fix = repaymentFor(loan, parseWad('1.5')); // 484 USDC, say
}
```

**Let people sign a safety net**, on testnet, with whatever wallet they have:

```ts
import { createNets, parseWad, shareOf } from '@akkuea/safer';

const nets = createNets();
const net = await nets.sign(wallet, {
  loan,
  market: debt.market,
  amount: shareOf(debt.amount, 25),
  limit: parseWad('1.20'),
});
for await (const look of nets.watch(net)) console.log(look.state);
```

`wallet` is an address and the `signAuthEntry` that wallets on Stellar share,
[SEP-43](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0043.md). A safety net is a line of text
with [a written format](docs/net-format.md), so whoever watches does not need our code either.

**It is not on npm yet**, so do not take our word that it installs. This packs the file that npm would serve,
installs it with npm in a new folder outside this repository, and uses it from there to read a loan on mainnet and
to rescue one on each protocol on testnet:

```bash
bun run try
```

You need Node.js 22.18 or later for that one. [The package](packages/sdk/README.md) and
[two programs that use it](examples/README.md) have the rest.

It is made of these, and of no other library than Stellar's own:

| Package                               | What it does                                                   |
| ------------------------------------- | -------------------------------------------------------------- |
| [core](packages/core/README.md)       | Risk math on exact integers. Knows no protocol and no network. |
| [soroban](packages/soroban/README.md) | Reads contracts so that every value comes from one ledger.     |
| [xoxno](packages/xoxno/README.md)     | Turns a XOXNO account into a position for `core`.              |
| [blend](packages/blend/README.md)     | Turns a Blend position into one for `core`.                    |
| [sdk](packages/sdk/README.md)         | `@akkuea/safer`, the package that people install.              |
| [actions](packages/actions/README.md) | Pays, and signs, sends and cancels safety nets. Testnet only.  |
| [cli](packages/cli/README.md)         | The command above.                                             |
| [web](packages/web/README.md)         | The web app, and the small server behind it.                   |
| [verify](packages/verify/README.md)   | Compares the numbers with the contracts, and runs the judge.   |

`bun run check` runs the format, the linter, the types and over 600 tests, offline and in half a minute. CI runs
the same command on every commit to `main`.

## More

- [Decisions](docs/decisions.md): what we chose, and what it costs
- [Verification](docs/verification.md): how we compared, and what is not covered
- [A year of prices](docs/backtest.md): what a safety net would have done, and what that does not prove
- [Risks](docs/risks.md): what can go wrong for a user
- [The text of a safety net](docs/net-format.md): for a wallet or a watcher in another language
- [Watching](docs/watching.md): three ways to have somebody look after a safety net
- [Servers](docs/rpc.md): which ones we ask, how much they take, and what happens when one fails
- [Contributing](CONTRIBUTING.md) and [security policy](SECURITY.md)

Licensed under [Apache-2.0](LICENSE).
