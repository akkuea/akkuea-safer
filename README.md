# Akkuea Safer

**Know how far your loan on Stellar is from liquidation, and what to do about it, before it happens.**

[How to run](#how-to-run) · [How it works](#how-it-works) ·
[Can you trust the numbers?](#can-you-trust-the-numbers) · [What is finished](#what-is-finished) ·
[Build on it](#build-on-it)

Paste an address. Safer finds its loans on [XOXNO Lending](https://github.com/XOXNO/rs-lending-xlm) and
[Blend v2.1](https://docs.blend.capital), reads them straight from the contracts on Stellar mainnet, and
answers in plain words. No wallet to connect and no key to give.

We compared it with the contracts on 72 real loans, 32 of them on mainnet, and every one matched.

![The web app on an invented loan: XLM can fall 3.2% before liquidation starts, and repaying 484 USDC would raise that to 33.3%](docs/images/loan.jpg)

## The problem

When you borrow against your XLM and its price falls too far, anyone can sell part of it to pay your
debt, and keep a bonus out of your pocket. That is a liquidation.

People owed [24 million dollars](https://defillama.com/protocol/blend) on Blend alone on 28 December 2026.
What a protocol gives them to watch is a ratio, such as "health 1.03". It does not say whether that is a
quiet week or ten bad minutes away.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/idea-dark.svg">
  <img alt="A loan has room above the line where liquidation starts. When the price falls, it loses room. If nobody acts, others sell the collateral. With Safer, the borrower sees it coming and repays or adds collateral in time." src="docs/diagrams/idea-light.svg">
</picture>

## What Safer answers

| You ask                           | Safer says, for example                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| How close am I?                   | XLM can fall 3.2% before liquidation starts, at $0.1152                                   |
| What if the market falls 10%?     | Which of your loans falls first, and how much is left in the others                       |
| What fixes it?                    | Repay 484 USDC and XLM can fall 33.3%                                                     |
| What would a liquidation cost me? | What somebody would pay for you, what they would take, and the difference that you lose   |
| Can I believe this number?        | How old each price is, and whether our health factor equals the one that the contract has |

It is for people who borrow on Stellar, and for wallets and teams that want to show them this. The web app
is in English and Spanish.

## How to run

You need [Bun](https://bun.com) 1.4 or later, and nothing else: no account, no key and no settings.

```bash
git clone https://github.com/akkuea/akkuea-safer
cd akkuea-safer
bun start          # installs, then serves http://localhost:3000 with live mainnet loans
```

Then, in three steps:

1. Press **Open an example**, then **Example 1**, an invented loan. XLM can fall 3.2% before liquidation
   starts. Choose a health of 1.50, and it says how much to repay.
2. Look up a number, such as `1`. Each one is a real account on XOXNO, read from mainnet as you look. Some
   owe nothing, and Safer says so.
3. Run `bun run safer xoxno 127`, a loan on testnet. After the health factor it says whether the contract
   gives the same one:

```console
$ bun run safer xoxno 127
XOXNO account 127 on testnet
Ledger 6507337, 2026-12-29 16:05 UTC

Health 1.0295, same as the protocol

            Asset       Amount      Value  Counts as    Price  Price age
Collateral  XLM    12,644.4071  $1,377.27  $1,034.61  $0.1089     12 min
Debt        USDC    1,005.1671  $1,004.95  $1,004.95  $0.9997       20 h

Liquidation starts if one of these happens
  XLM falls 2.8%, to $0.1058
  USDC rises 2.9%, to $1.0292

Any one of these brings health to 1.50
  repay 315.2835 USDC
  add 5,778.6152 XLM
```

Four days earlier, XLM could still fall 10.7% before this loan was in danger. If it has been liquidated by the
time you read this, try another number.

`bun run safer blend <address>` does it for Blend, and `--network mainnet` for real money.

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

There is no database and no copy of the chain. Nobody's address is stored or logged.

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

All 72 loans matched, 32 of them on mainnet. [The results, and what they do not prove](docs/verification.md).

Repeat it with `bun run verify --network mainnet`. The report names the ledgers, so that you can look them up.

### The contracts that it reads

These belong to XOXNO and Blend, not to us.

| Contract               | Network | Address                                                                                                                                                                 |
| ---------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| XOXNO, controller      | mainnet | [`CAUCMIN5KSXEVZ7NMXR3LZATGD5EFIEUI5XWTFLYRO2R5OTXI22WE5JX`](https://stellar.expert/explorer/public/contract/CAUCMIN5KSXEVZ7NMXR3LZATGD5EFIEUI5XWTFLYRO2R5OTXI22WE5JX)  |
| Blend, Fixed v2.1 pool | mainnet | [`CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO`](https://stellar.expert/explorer/public/contract/CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO)  |
| XOXNO, controller      | testnet | [`CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3`](https://stellar.expert/explorer/testnet/contract/CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3) |
| Blend, v2.1 pool       | testnet | [`CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q`](https://stellar.expert/explorer/testnet/contract/CB3447A446DY3USGWPIDXTNQHF5EX24XDQA2EN6TAZP62JTPBTNOA52Q) |

## What is finished

Everything here was made for this project after 14 December 2026. The first commit is from the 25th.

| Part                                                   | State                                                                        |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Loans on XOXNO and Blend v2.1, read from the contracts | Works on mainnet and testnet                                                 |
| Distance to liquidation, scenarios and plans           | Works, checked against the contracts                                         |
| What a liquidation would cost                          | Works. Blend's agrees with three real auctions, XOXNO's with no real one yet |
| Four public servers, each behind the other             | Works, [measured](docs/rpc.md) on 29 December 2026                           |
| Watching a loan while you are away                     | Not built. Safer reads when you open it                                      |
| Repaying from Safer                                    | Not built. You do it in the protocol, with your own wallet                   |
| An outside audit                                       | Not done                                                                     |

It cannot stop a liquidation, and prices can move faster than any oracle. [All the risks](docs/risks.md).

## Build on it

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/packages-dark.svg">
  <img alt="The packages in three levels. The web app, the command and the comparison use the adapters for XOXNO and Blend, and those use the exact math and the reader of contracts." src="docs/diagrams/packages-light.svg">
</picture>

Each package works alone, so a wallet can show the distance to liquidation in a few lines:

```ts
import { healthFactor } from '@akkuea/safer-core';
import { connect, networks, snapshot } from '@akkuea/safer-soroban';
import { controllers, readXoxnoAccount } from '@akkuea/safer-xoxno';

const { value } = await snapshot(connect(networks.mainnet), (view) =>
  readXoxnoAccount(view, { controller: controllers.mainnet, account: 1n }),
);
healthFactor(value.position); // the same 18 decimals as the contract
```

| Package                               | What it does                                                   |
| ------------------------------------- | -------------------------------------------------------------- |
| [core](packages/core/README.md)       | Risk math on exact integers. Knows no protocol and no network. |
| [soroban](packages/soroban/README.md) | Reads contracts so that every value comes from one ledger.     |
| [xoxno](packages/xoxno/README.md)     | Turns a XOXNO account into a position for `core`.              |
| [blend](packages/blend/README.md)     | Turns a Blend position into one for `core`.                    |
| [cli](packages/cli/README.md)         | The command above.                                             |
| [web](packages/web/README.md)         | The web app, and the small server that reads for it.           |
| [verify](packages/verify/README.md)   | Compares the numbers with the contracts, on both networks.     |

`bun run check` runs the format, the linter, the types and 400 tests, offline and in half a minute. CI runs
the same command on every commit to `main`.

## More

- [Decisions](docs/decisions.md): what we chose, and what it costs
- [Verification](docs/verification.md): how we compared, and what is not covered
- [Risks](docs/risks.md): what can go wrong for a user
- [Servers](docs/rpc.md): which ones we ask, how much they take, and what happens when one fails
- [Contributing](CONTRIBUTING.md) and [security policy](SECURITY.md)

Licensed under [Apache-2.0](LICENSE).
