---
title: 'Read loans in your app'
sidebarTitle: 'Read loans'
description: 'Install @akkuea/safer, find the loans of an address on XOXNO and Blend, say how far each is from liquidation and what would fix it, and look again for alerts.'
---

`@akkuea/safer` is everything that our web app is made of, in one package for wallets, lending pages and bots. It
asks Stellar by itself: there is no server of ours in between, and no key to get.

```bash
npm install @akkuea/safer
```

It needs Node.js 22.12 or later, or a browser, and is made of ES modules with types. Its only dependency is
`@stellar/stellar-sdk`.

![What is in the package. From @akkuea/safer, createSafer, riskOf and repaymentFor read a loan on mainnet or testnet, and createNets signs, reads, watches and cancels safety nets on testnet. The practice part opens loans with test money. All of them ask public Stellar servers, which read the contracts of XOXNO and Blend. The math part asks nobody.](./diagrams/sdk-parts-light.svg)

## Find the loans of somebody

```ts
import { createSafer, formatWad, parseWad, repaymentFor, riskOf } from '@akkuea/safer';

const safer = createSafer(); // mainnet, through public servers
const { loans, leftOut } = await safer.loansOf(address);

for (const loan of loans) {
  if (loan.status !== 'valued') continue; // the protocol has no price for something now

  const { health, liquidatable, moves } = riskOf(loan);
  if (health === null) continue; // nothing is owed

  const [first] = moves; // the price that needs to move the least
  if (first) {
    const share = formatWad(first.distance * 100n, 1);
    console.log(`${first.name} ${first.direction} ${share}%, and liquidation can start`);
  }

  const fix = repaymentFor(loan, parseWad('1.5'));
  if (fix) console.log(`Repay ${formatWad(fix.amount, 2)} ${fix.name} for a health of 1.5`);
  console.log(loan.id, loan.ledger.sequence, liquidatable);
}
console.log(`${leftOut} accounts were not read`);
```

`loansOf` looks on both protocols. For one account of XOXNO, use its number: `await safer.xoxnoLoan(8)`.

## What to keep in mind

- **Amounts, prices and ratios are `bigint` with 18 decimals**, in whole tokens. `parseWad('1.5')` makes one and
  `formatWad(health, 4)` writes it, cut and not rounded.
- **A loan is `valued` or `unpriced`.** An unpriced one has amounts and no health factor, because its protocol does not
  accept a price now. Show that, and not a zero.
- **Every amount and price of a loan is from `loan.ledger`.** Only `liquidation`, the settings that say what a
  liquidation costs, can be up to five minutes older. Two loans of the same address can be from different ledgers.
- **Prices have an age.** `moves` says it in seconds, as `age`. An old price hides danger.
- **XOXNO publishes a health factor.** It is in `loan.reportedHealth`. If it differs from ours, trust neither.
- **`moves` is in order of distance, and no more.** Our web app also puts assets that follow a currency later, because they barely
  move. That rule is in [`risk.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/client/risk.ts), and not in the package.

## Look again and again

```ts
import { createSafer, parseWad, riskOf } from '@akkuea/safer';

const stop = new AbortController();
for await (const seen of createSafer().follow(address, { every: 60_000, signal: stop.signal })) {
  if (!seen.ok) continue; // nobody answered this time, and the next look may work
  for (const loan of seen.lookup.loans) {
    if (loan.status !== 'valued') continue;
    const { liquidatable, moves } = riskOf(loan);
    const [first] = moves; // none when it can be liquidated already
    if (liquidatable) console.log(`${loan.id} can be liquidated now`);
    else if (first && first.distance < parseWad('0.05')) console.log(`${loan.id} is close`);
  }
}
```

[`alert.ts`](https://github.com/akkuea/akkuea-safer/blob/main/examples/bot/alert.ts) is a whole program that does this once.

## Use your own server

Public servers take a few requests a second, and [each has its limits](./rpc.md). With many users, bring your own:

```ts
import { createSafer, publicServers } from '@akkuea/safer';

const safer = createSafer({
  servers: [
    { name: 'Mine', url: 'https://rpc.example.com', limits: { perSecond: 50, atOnce: 8 } },
    publicServers.gateway, // asked only when the first one fails
  ],
  onFailure: (server, error) => console.warn(server, error),
});
```

When a browser asks by itself, whoever runs the server sees the address together with the IP address of that person.

## Only the math

`@akkuea/safer/math` asks no network and brings no other package. It is quick enough to move a price on every frame of
a slider.

```ts
import { healthFactor, withPrices, withRepayment } from '@akkuea/safer/math';

const { position } = loan; // from createSafer
const fallen = withPrices(position, new Map([[debt.asset, 1_100000000000000000n]])); // 10% more
const repaid = withRepayment(fallen, debt.market, debt.amount / 4n);
console.log(healthFactor(fallen), healthFactor(repaid));
```

## Read next

- [Let people sign a safety net](./sdk-safety-nets.md)
- [Every export](./sdk-reference.md)
- [Two programs that use only the package](https://github.com/akkuea/akkuea-safer/blob/main/examples/README.md)
