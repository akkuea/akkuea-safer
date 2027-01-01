# @akkuea/safer

How far a loan on Stellar is from liquidation, and a repayment that its owner signs before it falls. For
wallets, lending pages and bots, on [XOXNO Lending](https://github.com/XOXNO/rs-lending-xlm) and
[Blend v2.1](https://docs.blend.capital).

```bash
npm install @akkuea/safer
```

**[Documentation](https://akkuea.mintlify.site/sdk)** · [Safety nets](https://akkuea.mintlify.site/sdk-safety-nets) · [Every function](https://akkuea.mintlify.site/sdk-reference) · [The app that is made with it](https://safer.acachete.xyz)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../docs/diagrams/sdk-parts-dark.svg">
  <img alt="What is in the package. From @akkuea/safer, createSafer, riskOf and repaymentFor read a loan on mainnet or testnet, and createNets signs, reads, watches and cancels safety nets on testnet. The practice part opens loans with test money. All of them ask public Stellar servers, which read the contracts of XOXNO and Blend. The math part asks nobody." src="../../docs/diagrams/sdk-parts-light.svg">
</picture>

## Say how close a loan is

It reads mainnet from the contracts, through public servers that need no account. There is no key, and no server
of ours in between.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../docs/diagrams/sdk-read-dark.svg">
  <img alt="From an address to a decision, with an invented loan. loansOf finds 18,000 XLM that back 1,555 USDC. riskOf says that its health is 1.03 and that liquidation can start if XLM falls 3.2%. repaymentFor says that paying 484 USDC takes health to 1.50, and then XLM could fall 33.3%." src="../../docs/diagrams/sdk-read-light.svg">
</picture>

```ts
import { createSafer, parseWad, repaymentFor, riskOf } from '@akkuea/safer';

const safer = createSafer();
const { loans } = await safer.loansOf(address); // on both protocols

for (const loan of loans) {
  if (loan.status !== 'valued') continue; // its protocol has no price for something now
  const { health, moves } = riskOf(loan);
  const [first] = moves; // the shortest way to a liquidation: XLM falls 3.2%, say
  const fix = repaymentFor(loan, parseWad('1.5')); // 484 USDC, say
}
```

`safer.follow(address)` looks again every minute, for alerts. When a look fails it says so and goes on.

## Let people sign a safety net

A repayment that a borrower signs today and anybody can send later. All that whoever has it can do is pay that
debt, once, from the borrower's wallet. **Testnet only**, until a second person has reviewed what signs.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../docs/diagrams/sdk-net-dark.svg">
  <img alt="The life of a safety net. Your app calls sign, the wallet of the borrower approves each amount, and the result is one line of text. Whoever watches has that text. While health is 1.30 it waits. At 1.045, below the limit of 1.20, it sends the signed repayment. Stellar checks the signature, the payment leaves the wallet of the borrower, and health goes up to 1.39." src="../../docs/diagrams/sdk-net-light.svg">
</picture>

```ts
import { createNets, parseWad, shareOf } from '@akkuea/safer';

const nets = createNets();
const net = await nets.sign(wallet, {
  loan, // from createSafer({ network: 'testnet' })
  market: debt.market, // from loan.position.debt
  amount: shareOf(debt.amount, 25),
  orElse: [shareOf(debt.amount, 10)], // if the wallet holds less by then
  limit: parseWad('1.20'),
});
```

`wallet` is an address and the `signAuthEntry` of
[SEP-43](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0043.md), the interface that wallets on
Stellar share. The keys stay there. It asks once for each amount, and on Blend twice, because Blend wants another call
once a liquidation has begun. All of them carry one number, so only one can ever pay. `net` is one line of text. Store it, send it to somebody, or watch it yourself:

```ts
for await (const look of nets.watch(net)) {
  if (look.state === 'sent') console.log(look.health, look.after, look.amount, look.hash);
}
```

Whoever watches needs no code and no key either. The package brings a command:

```bash
npx @akkuea/safer alerts                          # once, so that it writes to you alone, through Telegram
npx @akkuea/safer watch safer-net-1.1_2000.AAAA…
```

It can also follow a loan on mainnet, and [write to you when its health is low](https://akkuea.mintlify.site/watching#alerts).

- **`nets.read(net)`** says what a net does, from what was signed and not from what somebody says about it. It
  refuses anything else than one repayment to a contract that it knows. Use it on a net that comes from somebody
  else.
- **`from: 'loan'`** in a wish has the loan pay with its own collateral of what it owes, so the wallet can be empty.
  [What that costs](https://akkuea.mintlify.site/collateral).
- **`stepsFor(loan, steps)`** works out the amounts from the health to go back to, for one net or for several.
- **`nets.cancel(wallet, net)`** makes every copy worthless.
- **[The format](https://akkuea.mintlify.site/net-format)** is written down, for a
  watcher in another language.

## Try it with test money

```ts
import { createPractice, practiceWallet } from '@akkuea/safer/practice';

const wallet = practiceWallet();
const practice = createPractice();
const loan = await practice.open(wallet, 'blend'); // or 'xoxno'
await practice.fall(wallet, loan); // takes collateral out, because nobody can move a price
await practice.giveBack(wallet, loan);
```

## Only the math

`@akkuea/safer/math` is the exact arithmetic of a position, with no network and no other package. It is quick enough
to move a price or try a repayment on every frame of a slider.

```ts
import { healthFactor, withPrices, withRepayment } from '@akkuea/safer/math';
```

## What to know

- **Amounts, prices and ratios are `bigint` with 18 decimals.** `parseWad('1.5')` makes one, and
  `formatWad(health, 4)` writes it.
- **Every value of a loan is from one ledger**, and `loan.ledger` says which.
- **Public servers take a few requests a second.** With many users, pass your own in `servers`. When a browser asks
  by itself, whoever runs the server sees the address together with the IP address of that person.
- **It runs in browsers and in Node.js 22.12 or later**, as ES modules. Its only dependency is
  `@stellar/stellar-sdk`, and no object of that package goes in or out, so yours can be another version.
- **No promises.** The limit is a wish of the borrower that whoever watches keeps, and nobody can promise to stop a
  liquidation. [All the risks](https://akkuea.mintlify.site/risks).

Two programs that use it are in [examples](https://github.com/akkuea/akkuea-safer/tree/main/examples).
Apache 2.0.
