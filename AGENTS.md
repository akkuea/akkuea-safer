# Working in this repository

For people and for coding agents. The rules in full are in [CONTRIBUTING.md](CONTRIBUTING.md), and
[llms.txt](llms.txt) lists every page and the files to begin with.

## What this is

Akkuea Safer says how far a loan on Stellar is from liquidation, and lets its owner sign a repayment that anybody can send
later. It reads two protocols, XOXNO Lending and Blend v2.1. TypeScript, run and tested with Bun 1.4 or later.

## Where things are

| Folder                               | What is in it                                                        |
| ------------------------------------ | -------------------------------------------------------------------- |
| [packages/core](packages/core)       | The math of a position. No protocol and no network                   |
| [packages/soroban](packages/soroban) | Reads contracts at one ledger, through several servers               |
| [packages/xoxno](packages/xoxno)     | Adapter for XOXNO                                                    |
| [packages/blend](packages/blend)     | Adapter for Blend v2.1                                               |
| [packages/actions](packages/actions) | Payments and safety nets. The only code that sends, on testnet only  |
| [packages/sdk](packages/sdk)         | `@akkuea/safer`, what others install                                 |
| [packages/cli](packages/cli)         | The command                                                          |
| [packages/web](packages/web)         | The web app and its server                                           |
| [packages/verify](packages/verify)   | Compares Safer with the contracts, and checks what the README claims |
| [docs](docs)                         | The documentation. [docs.json](docs/docs.json) is its menu           |

[Architecture](docs/architecture.md) follows a lookup and a safety net through the files.
The documentation is online at [akkuea.mintlify.site](https://akkuea.mintlify.site), made from `docs`.

## Commands

```bash
bun install
bun run check                 # format, lint, types and tests: no network, half a minute
bun test packages/core        # the tests of one package
bun run format                # writes the format
bun run judge --quick         # the claims, against Stellar: network, three to four minutes
bun run diagrams              # after changing docs/diagrams/source
bun run llms                  # after changing a title or a description in docs
```

## Rules that are easy to break

- An amount, a price or a ratio is a `bigint` with 18 decimals. Never a `number`.
- Every rounding says its direction. Against the user's safety, unless the contract does otherwise.
- The amounts, interest, prices and risk factors of a loan come from one ledger. Read them inside `snapshot`.
- Nothing signs or sends on mainnet. Do not add an option that does.
- `termsOf` in `packages/actions/src/net.ts` decides what a safety net may be. A change there needs a test that tries to
  get past it.
- What a protocol does is cited from its contract, with the commit. XOXNO's code has a noncommercial license: do not copy it.
- No keys, and nothing that says whose a real loan is, in code, tests, recordings or logs.
- The web app has no framework, and its texts are in English and in Spanish. Both have to have every text.
- Claims have a source. A new number in the documentation needs the command that repeats it.
- Commits are [Conventional Commits](https://www.conventionalcommits.org), one change each, and each passes `check`.
