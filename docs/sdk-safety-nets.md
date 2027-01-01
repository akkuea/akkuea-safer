---
title: 'Sign and watch safety nets'
sidebarTitle: 'Safety nets'
description: 'How a wallet or a lending page adds a safety net with @akkuea/safer, connects any SEP-43 wallet, watches the net, shows what it does and cancels it. Testnet only.'
---

**Testnet only.** `createNets` has no option for mainnet.

![The life of a safety net. Your app calls sign, the wallet of the borrower approves each amount, and the result is one line of text. Whoever watches has that text. While health is 1.30 it waits. At 1.045, below the limit of 1.20, it sends the signed repayment. Stellar checks the signature, the payment leaves the wallet of the borrower, and health goes up to 1.39.](./diagrams/sdk-net-light.svg)

## Connect a wallet

`Wallet` is an address and the `signAuthEntry` of
[SEP-43](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0043.md). With Stellar Wallets Kit:

```js
const { address } = await StellarWalletsKit.authModal();
const wallet = { address, signAuthEntry: StellarWalletsKit.signAuthEntry };
```

Without a wallet, `practiceWallet()` makes one with a new key, for tests.

## Sign one

```ts
import { createNets, createSafer, parseWad, shareOf } from '@akkuea/safer';

const { loans } = await createSafer({ network: 'testnet' }).loansOf(wallet.address);
const loan = loans[0];
if (loan?.status !== 'valued') throw new Error('there is no loan');
const debt = loan.position.debt[0];
if (!debt) throw new Error('nothing is owed');

const nets = createNets();
const net = await nets.sign(wallet, {
  loan,
  market: debt.market,
  amount: shareOf(debt.amount, 25), // a quarter of the debt
  orElse: [shareOf(debt.amount, 10)], // if the wallet holds less by then
  limit: parseWad('1.20'),
  days: 7, // 28 at most
});
```

- **The wallet asks once for each amount, and on Blend twice**, because Blend wants another call once a liquidation has
  begun. Tell people before. All of the signatures carry one nonce, so only one can ever pay.
- **`net` is one line of text.** Store it, send it to whoever will watch, or both. It is no secret key, but whoever has
  it can send it.
- **Leave room.** For loans that began at a health of 1.30, a limit of 1.05 came too late for some in a year of real
  prices. One of 1.10 did not, even with somebody looking only every 6 hours. [The numbers](./backtest.md).

## Start from the health you want

People think in "bring me back to 1.50", and not in amounts. `stepsFor` works out the amounts, for one net or for several. It is in the package from version 0.1.4 on.

```ts
import { parseWad, stepsFor } from '@akkuea/safer';

const signed: string[] = [];
for (const step of stepsFor(loan, [
  { limit: parseWad('1.20'), goal: parseWad('1.30') }, // a little first
  { limit: parseWad('1.10'), goal: parseWad('1.50') }, // and more if it goes on falling
])) {
  signed.push(await nets.sign(wallet, { loan, ...step }));
}
```

- **Give the highest limit first.** Each amount counts on the ones before it being paid.
- **A goal is not a promise.** It holds right at the limit. After a deeper fall, or with interest, health ends lower.
- **Watch them together, in that order:** `npx @akkuea/safer watch <first> <second>`. With `nets.look`, look at each in turn
  and not at the same time, so that the second sees what the first did. [Why](./safety-net.md#in-two-steps).

## Pay with the loan itself

When a loan holds some of what it owes as collateral, the net can pay with that, and the wallet can be empty. From version 0.1.4
on:

```ts
import { createNets, parseWad, shareOf } from '@akkuea/safer';
import { practiceWallet } from '@akkuea/safer/practice';

const owner = practiceWallet(); // it signs a whole transaction here, so it needs `signTransaction` too
const amount = shareOf(debt.amount, 30);
await createNets().reserve(owner, { loan, market: debt.market, amount }); // if the loan holds none yet
const own = await createNets().sign(owner, {
  loan,
  market: debt.market,
  amount: shareOf(amount, 99), // a deposit comes back a hair smaller
  limit: parseWad('1.20'),
  from: 'loan',
});
```

- **`sign` refuses one that would fail at its own limit**, with a `NetError` that says from which health the protocol takes it.
- **Say what it costs.** That collateral can go in a liquidation, and repaying with the same money today lifts health more.
  [All of it](./collateral.md).
- `stepsFor` counts on money of the wallet, so its amounts are too small here.

## Watch it

```ts
for await (const look of nets.watch(net, { every: 15_000 })) {
  switch (look.state) {
    case 'waiting':
      console.log('health', look.health, 'it could pay', look.amount);
      break;
    case 'sent':
      console.log(`repaid ${look.amount} in ${look.hash}`, look.health, look.after);
      break;
    case 'unreachable':
      console.log('nobody answered', look.error);
      break;
    default:
      console.log(look.state, look.over); // short, auction, forged, refused, used or expired
  }
}
```

It ends when the net was sent, was used or expired. `nets.look(net)` looks a single time.
[What each state means](./safety-net.md#what-each-state-means).

Watching needs no code either: `npx @akkuea/safer watch <net>`.

## Show what a net does

Never trust a net that comes from somebody else, or a page that describes one. `read` answers from what was signed, and
throws a `NetError` for anything that is not one repayment to a contract that it knows:

```ts
const { owner, loan: of, amount, orElse, limit, expires, stopsLiquidation } = await nets.read(net);
console.log(owner, of.protocol, amount, orElse, limit, expires, stopsLiquidation);
```

`read` does not check the signature itself. `look` does, and says `forged`.

## Cancel it

```ts
const hash = await nets.cancel(wallet, net);
```

The owner signs once, and then Stellar refuses every copy. Do it too when somebody repays by hand and does not want the
net any more.

## Try all of it with test money

```ts
import { createPractice, practiceWallet } from '@akkuea/safer/practice';

const somebody = practiceWallet();
const practice = createPractice();
const opened = await practice.open(somebody, 'blend'); // or 'xoxno', and { health } for a copy of a loan
await practice.fall(somebody, opened); // takes collateral out, because nobody can move a price
await practice.giveBack(somebody, opened); // so that others can borrow it
```

To practise with a loan as near to liquidation as a real one, open it with `{ health: parseWad('1.23') }`, from 1.15 to 10. If one
is open already, it borrows more or gives some back until it has that health.

[`rescue.ts`](https://github.com/akkuea/akkuea-safer/blob/main/examples/bot/rescue.ts) does the whole path in about a minute, and [`page.ts`](https://github.com/akkuea/akkuea-safer/blob/main/examples/page/page.ts)
does it in a browser.

## What to tell people

The limit is a wish that whoever watches keeps, the money has to stay in the wallet, and nobody can promise to stop a
liquidation. [All the risks](./risks.md).
