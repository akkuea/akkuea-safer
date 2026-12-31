---
title: 'Decisions'
description: 'Seventeen choices that would be expensive to reverse, such as having no contract, reading from a server and signing in advance, each with its reason and what it costs.'
---

Each entry is a choice that would be expensive to reverse. Newest last. To change one, add a new
entry that replaces it.

## 1. No smart contracts of our own

Safer reads and calls the contracts of the protocols it supports. A contract of ours would need
audits, upgrades and user trust that we have not earned, and it would put users at risk from our code.

This costs us features. Blend requires the borrower's authorization to repay a debt, so Safer cannot
repay a Blend loan on a user's behalf.

## 2. Three layers, in order

| Layer      | What it does                                                        | Who signs                 |
| ---------- | ------------------------------------------------------------------- | ------------------------- |
| 1. See     | Health, distance to liquidation, what-if prices, age of every price | Nobody                    |
| 2. Act     | Alerts, and a rescue transaction ready to sign                      | The user                  |
| 3. Protect | Repays debt from a capped reserve that the user funds               | A key that Safer operates |

A layer starts only when the one before it is accurate on real positions. Layer 3 covers XOXNO only,
because of decision 1, and requires the user to accept the [risks](./risks.md) first.

## 3. The contract is right, and we are not

Where a protocol publishes a health factor, that value wins, and ours is a cross-check. A difference
is a bug or stale data, and the user is told. Where a protocol publishes none, our arithmetic must
follow the contract's own, including the direction of every rounding.

We [compare both on real positions](./verification.md) before trusting either adapter.

## 4. Every figure carries its ledger

A position is read at a single ledger. Values from different ledgers are never mixed, and every price
is shown with its age. An old price is a risk of its own.

## 5. No promises

Nothing we publish says that Safer prevents liquidation. Prices can move faster than any oracle,
network or keeper.

## 6. Our server reads the network, not the browser

The web app asks a small server of ours, and that server asks Stellar.

- **Privacy.** A public RPC server would otherwise see the address that somebody looks up together with
  the IP address of that person. Now it sees only us.
- **Limits.** Public servers allow a few requests a second. One queue can respect that, and share what
  rarely changes, such as the settings of a pool. Every browser on its own cannot.
- **Keys.** A paid RPC server is reached with a key, which a browser cannot hide.
- **Size.** The page needs no Stellar library, so it opens fast on a slow phone.

It costs us a server to run, and it asks people to trust us with the addresses they look up. We do not
store them or write them to a log. They travel in the body of a request and stay behind the `#` of the
page's address, because servers and proxies log everything before it.

When the network is slow, the page says so, and gives up after 45 seconds. When it is down, the last
numbers stay on the page with their age and a warning.

## 7. No framework in the browser

The pages are functions from a state to HTML, and a hundred lines put that on the screen. There are
about ten pages and one kind of interaction, so a framework would add more than it saves: more code to
load, and more packages that could be compromised in a tool that people use when their money is at risk.

It costs us what a framework gives for free. If the pages come to need nested state or long lists, we
should take one instead of growing our own.

## 8. Vercel hosts it, as files and one function

The pages are plain files, and one function reads the network. We build that ourselves and hand it over
finished, instead of letting Vercel work out our packages. So what goes out is what our tests ran, and
another host would need only a small entry like `packages/web/vercel/function.ts`.

Bun builds the function and Node.js runs it, because Bun on Vercel is a beta.

It costs us one queue for the RPC server. Each instance of the function has its own, so when many people
come at once they can ask for more than we planned. The RPC server then says no, and we ask the next one.

## 9. Only the newest version of Blend

Blend v2.1 runs the same pool contract as v2, down to the hash of its code, with a new backstop. On 28
December 2026 its Fixed v2.1 pool was lending and held nearly all of Blend's debt. The main pools of v2
took no new loans.

Reading v2 as well would cost requests on every lookup, for pools that only shrink. So Safer reads the
one pool that the backstop of v2.1 lists.

It costs whoever still owes on v2: Safer does not see that loan. The pages say so where it could
mislead, on a search that finds nothing and under a list of loans, and send people to Blend.

## 10. What a liquidation costs is the worst that the rules allow

A liquidator chooses how much to take, and on Blend also when. So the page of a loan shows the largest
liquidation that the contract would accept, at the price where it starts. That is what a liquidator
wants too. Under it, the page says what could make it cost less or more.

On Blend the cost of an auction grows from nothing to that figure in the last two of its first 17
minutes. One number would mislead, so the page shows both ends: what it costs when somebody takes it as
soon as it pays 1%, and what it costs when nobody does.

It costs us a longer explanation than the rest of the page has. And the 1% comes from three auctions, so
it needs another look once there are more.

## 11. Several public servers, in order

Safer asks one public RPC server, and the next one when that is out of reach, busy, slow or behind. The
one that failed rests for ten seconds, and twice as long each time that it fails again. None of them needs
an account. [What each one takes](./rpc.md) decided the order.

A loan can start on one server and finish on another. No numbers from different moments mix, because every
answer says which ledger it is about, and `snapshot` starts over unless all of them agree.

It costs privacy and promises. Up to four operators, instead of one, can see which addresses Safer asks
about, though not who asked. And nobody owes us an answer. If many people come, a server with a key goes in
front, in `SAFER_RPC_URL`, and the public ones stay behind it.

## 12. A signature in advance, instead of a reserve or a contract

This replaces the third layer of decision 2, and the second paragraph of decision 1.

Automatic protection usually needs one of two things: a contract that holds the position, or a key that
somebody else operates. The first needs an audit and asks people to move their loan. The second asks
them to trust us with money.

Stellar has a third way. An authorization can be signed apart from any transaction, for one call with
exact arguments, with an expiry of its own. We tried it on the contracts that already exist, and a
stranger could send a repayment that the borrower had signed before:

| Protocol | Method   | Sent by a stranger, on testnet                                     |
| -------- | -------- | ------------------------------------------------------------------ |
| XOXNO    | `repay`  | `33adb6e441ec1c0d25461bb57e57ce4738c387bd885b7ca594e84823e9e0040d` |
| Blend    | `submit` | `48d9c76d0f630add98830515c2509fb5b98c320a9357276de44cc8faf810d686` |

Sending either of them again was refused, because Stellar keeps the number of every signature that was
used. A net that lasted 500,000 ledgers, about 29 days, was accepted, and one of 3,110,000 was not.

Two more things had to be true, and we tried them on both protocols too:

- **It can be cancelled.** Stellar takes a number once, whatever it signs. So the owner signs the number of
  the net again, on a payment of nothing to themselves. After `7fd7216edae24dfdf590a0af844e442d2ef7094dc89bb9ab96b863a0336c29b7`
  on XOXNO and `354726e603a45e9a87328910e35a84f31de64dbe77cbd62cdfce77f4c07d2a86` on Blend, the net was refused.
- **It cannot pay too much.** With 100 XLM owed, a net for 150 closed the debt and the rest stayed with the
  borrower: `861c700712730546c8a9d9733188f8d13a9c86eb224251e03c3a8e0aa8cfcd6e` and
  `f6d64231c3ca9b5c38a756ace0c66ac94e717e0946a53b9000e6af34d22b1a85`.

So the borrower keeps the loan, the money and the keys, and nobody has to trust a contract of ours.

It costs what a contract could do. The health limit is not enforced on the network, the amount is fixed
when it is signed, and the money has to wait in the wallet. [Risks](./risks.md) says so to the user.

## 13. Payments run on testnet only

Reading is on mainnet, and everything that signs is on testnet. The code that signs and sends knows only
testnet, and no setting changes that.

On mainnet a payment can be rehearsed. We ask the network to simulate it on the contract that has the real
loan, as if its owner had signed, and it throws the result away. So people can see today that it would work
for them, without signing anything.

A wrong number on a page costs trust. A wrong payment costs money, and nobody but its author has read this
code yet. Before it reaches mainnet, a second person reviews it, as the [rules](https://github.com/akkuea/akkuea-safer/blob/main/CONTRIBUTING.md) ask.

It costs the people who need it today. They can read their loan here, and act in the interface of the
protocol.

## 14. Two signatures with one number, for a liquidation that has begun

Blend refuses any call of a borrower that leaves a liquidation open, with error 1212. So a plain repayment is
worth nothing in the minutes when it matters most. The pool does take a repayment that calls the auction off in
the same call, as long as health ends above 1.

One signature cannot be both. The second call fails when there is no auction to call off, and the first one when
there is. So on Blend the borrower signs both, and we give both the same number. Stellar takes a number once: when
one of them is used, or cancelled, the other is worthless too.

We tried it on testnet with a loan that fell below 1 by interest alone. The auction was opened in
`559b09db739cd88510b07145da2cd81e3bebafce360c78cd9dfc007571ec040c`, and the net called it off in
`14429924d63670a33ea7cf11a77450034140959bec6118d6bdab42606f932efc`.

It costs a second question in a wallet, and it only helps on Blend. XOXNO liquidates in a single transaction, so
there is nothing to call off.

## 15. More resources than the network says that a call needs

Stellar simulates a call and says how much computing it takes, to the instruction. We sent transactions with
exactly that, and one in several failed on XOXNO: other people had moved the same market in between, and the call
took 92 instructions more. A safety net is sent when many people act at once, so that is where it would fail.

So every transaction asks for 30% more than the simulation says, or for the most that the network takes. When a
server does not say how much that is, the net goes anyway. And a net that still fails in a ledger goes
again, up to four times. A transaction that fails uses up nothing, so the signature is still good. If somebody
else sent it first, the network says so.

It costs a higher fee, which whoever sends the net pays.

## 16. One package for others, and no server of ours

Wallets and lending pages already have the people who owe. So what they need is something to build in, and we
looked at four shapes for it:

| Shape                      | What it asks of them                      | Why, or why not                                                                         |
| -------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------- |
| **One package for npm**    | To install it                             | Chosen. It is how they already use Blend and Stellar, and it asks the network by itself |
| A server that answers them | To trust it, and to depend on it being up | It would see who looks up whom, and stop when we stop                                   |
| A piece of page to embed   | To load our code from our site            | Their page would then hold code that we can change, next to a wallet                    |
| Our packages, one by one   | To choose among six                       | They are how we keep the parts apart, and nobody else has to know that                  |

- **Any wallet signs.** It takes the interface of SEP-43 and no wallet by name.
- **Only text and numbers go in and out.** No object of Stellar's library does, so theirs can be another version.
- **The safety net has [a written format](./net-format.md).** Whoever watches can use another language.
- **Our web app reads loans with the same package**, so what others get is what we use.
- **It is tried from outside.** `bun run try` installs the packed file with npm in a new folder and uses it there.

It costs us a promise: now that it is on npm, what it exports cannot change without a new version.

## 17. More than one amount, with one number

A repayment that a wallet cannot make in full does not make half of it. It fails. So whoever spent some of the money
after signing had a safety net that would pay nothing, and that is when somebody is most likely to need one.

We looked at three ways to pay what there is:

| Way                                      | What it costs                                                                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| A contract that looks in the wallet      | New code to trust with everybody's money, and [we have none](#12-a-signature-in-advance-instead-of-a-reserve-or-a-contract) |
| Two safety nets, for two amounts         | Both can be sent, one after another, so the borrower agrees to pay both                                                     |
| **Several amounts, all with one number** | One more question in a wallet for each, and two on Blend                                                                    |

We took the third. Stellar takes a number once, so a borrower never agrees to more than the largest amount, which
they had already agreed to. The web app offers half. The package takes up to three smaller amounts.

- **The largest goes first.** Paying more of a debt never makes a loan worse, and a net is worth nothing after it was
  used. So a smaller one goes only when the wallet cannot pay the larger one, and for no other reason.
- **Whoever has them can choose.** Somebody who wants to do harm can send the smallest one early, and then the loan has
  no safety net. They could already send the only one early. [All the risks](./risks.md).

`bun run judge` tries it on both protocols: the borrower signs two amounts, spends the money, and the smaller one goes.
