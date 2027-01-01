---
title: 'Development'
description: 'How to set up the repository, the command for each kind of check with what it needs and how long it takes, where the tests get their data, and how to add a protocol or a page of this documentation.'
---

## Set up

You need [Bun](https://bun.com) 1.4 or later.

```bash
git clone https://github.com/akkuea/akkuea-safer
cd akkuea-safer
bun install
bun run check
```

`bun run check` is the format, the linter, the types and every test. CI runs the same. It needs no network, and takes
about half a minute.

## Commands

| Command                     | What it does                                                                               | Needs                             |
| --------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------- |
| `bun run check`             | Format, lint, types and tests                                                              | Nothing                           |
| `bun test packages/actions` | The tests of one package                                                                   | Nothing                           |
| `bun run format`            | Writes the format                                                                          | Nothing                           |
| `bun run web`               | The web app at `http://localhost:3000`                                                     | Network                           |
| `bun run judge`             | Checks 25 claims on Stellar                                                                | Network, five minutes             |
| `bun run verify`            | Compares loans with the contracts. `--network mainnet --sample all` for all of them        | Network, some minutes             |
| `bun run mutants`           | Makes mistakes on purpose, and sees whether the tests notice                               | Two minutes                       |
| `bun run evidence`          | Checks the saved rescues                                                                   | Nothing                           |
| `bun run verify:alerts`     | Has the command watch a loan, and reads the alerts that arrive                             | Network, a minute                 |
| `bun run backtest`          | A year of prices                                                                           | Nothing                           |
| `bun run try`               | Installs the package from its file, outside the repository, and uses it                    | npm, Node.js 22.18, network       |
| `bun run verify:steps`      | Two nets for one loan, and whether each pays in its turn                                   | Network, a minute                 |
| `bun run verify:copy`       | A practice loan with the health of another one                                             | Network, a minute                 |
| `bun run verify:collateral` | [Repays a loan with the loan itself](./collateral.md)                                      | Network, a minute                 |
| `bun run verify:reserves`   | Reads which markets of mainnet let a loan pay with itself                                  | Network, a minute                 |
| `bun run verify:interest`   | Compares the rates with what the contracts add in a minute                                 | Network, two minutes              |
| `bun run screens:own`       | The same as `verify:collateral`, pressed in a browser                                      | Chrome, network                   |
| `bun run try:alerts`        | A whole rescue on testnet that [writes to you](./watching.md#try-them-with-a-whole-rescue) | `bun safer alerts` first, network |
| `bun run try --published`   | The same, with the version that npm serves                                                 | npm, Node.js 22.18, network       |
| `bun run screens`           | Opens every page of the web app in a browser, and takes pictures                           | Chrome                            |
| `bun run diagrams`          | Draws the pictures of the documentation again                                              | Nothing                           |
| `bun run diagrams:png`      | Copies some of them as PNG, for sites that show no SVG                                     | Chrome, the font Inter            |

All of them are in [`package.json`](https://github.com/akkuea/akkuea-safer/blob/main/package.json).

## Rules

They are in [CONTRIBUTING.md](https://github.com/akkuea/akkuea-safer/blob/main/CONTRIBUTING.md). The ones that surprise people:

- Amounts are `bigint`, and a `number` never holds one.
- Every rounding has a direction and a reason.
- What a protocol does is written with its source: the contract and the commit, or a recorded ledger.
- XOXNO's contracts have a noncommercial license. Call them, and copy nothing.
- Anything that can move real funds needs two people.

## Where the tests get their data

- **Recorded ledgers.** `recorder` in [`recording.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/soroban/src/recording.ts) keeps what the network
  answered, and `replay` repeats it. The recordings say nothing about whose loan it is.
- **The contracts' own tests.** The arithmetic of Blend and the liquidations of XOXNO are checked with cases of their own
  suites, named in each test.
- **A pretend testnet.** [`fake.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/test/fake.ts) is a small server that takes and refuses
  transactions.
- **Random positions**, with `fast-check`, for what has to hold always. For example, a price that `liquidationPoint` names is safe
  and the next one is not.

## Add a protocol

1. Write an adapter like [`blend`](https://github.com/akkuea/akkuea-safer/blob/main/packages/blend/README.md) or [`xoxno`](https://github.com/akkuea/akkuea-safer/blob/main/packages/xoxno/README.md). It reads
   through a `View` and answers a `LendingAccount`, with the contract's rounding.
2. Record a real loan and test the adapter on it.
3. Compare it with the contract on every loan that can be found, in [`verify`](https://github.com/akkuea/akkuea-safer/blob/main/packages/verify/README.md). Nothing
   uses the adapter before that.
4. Add it to [`reader.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/sdk/src/reader.ts), so that the package and the web app find those loans.
5. For safety nets, teach `termsOf` in [`net.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/actions/src/net.ts) its call, and only that call.
6. Write down what you chose in [Decisions](./decisions.md).

## This documentation

It is Markdown in [`docs`](https://github.com/akkuea/akkuea-safer/tree/main/docs), in the format of
[Mintlify](https://www.mintlify.com/docs), and it is online at [akkuea.mintlify.site](https://akkuea.mintlify.site). It reads the same on GitHub.

- [`docs.json`](https://github.com/akkuea/akkuea-safer/blob/main/docs/docs.json) has the menu. A page that is not there fails the tests.
- Every page starts with a `title` and a `description`. The description has to make sense alone, because lists and search
  show only that.
- Links between pages are like `./risks.md`, which work on GitHub and on Mintlify. Links to code are whole addresses on
  GitHub.
- After changing a title or a description, run `bun run llms`. It writes [`llms.txt`](https://github.com/akkuea/akkuea-safer/blob/main/llms.txt), the index for language
  models.
- The tests check that every page, heading, file and test that a page names exists.

To see it as Mintlify shows it, with their command: `cd docs && npx mint dev`. The workflow
[docs](https://github.com/akkuea/akkuea-safer/blob/main/.github/workflows/docs.yml), started by hand on GitHub, asks that command whether it can build the pages and
whether a link is broken.
