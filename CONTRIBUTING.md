# Contributing

```bash
bun install
bun run check
```

`check` runs formatting, lint, types and tests, and CI runs the same command.

## Rules

- **Amounts are integers.** Money, prices and ratios are `bigint` fixed-point values. A `number` never
  holds any of them.
- **Every rounding has a direction, and a reason.** Round against the user's safety margin, never in
  its favor, unless the contract does otherwise.
- **Claims have a source.** Protocol behavior cites the contract and commit, or a recorded ledger.
- **No real keys, no real funds.** Tests use public data, and sign only with keys that they make up.
- **Two people for anything that can move real funds.** One writes it and another reviews it. Until then
  it runs on testnet only.
- **No borrowed code without a compatible license.** The XOXNO contracts are under PolyForm
  Noncommercial: call them, do not copy them.

## The packages

They use no other library than Stellar's own.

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

## Commits

[Conventional Commits](https://www.conventionalcommits.org), one logical change each, and every commit
passes `check` on its own. The body says why when the subject does not.

## Publishing the package

1. Change `version` in [`packages/sdk/package.json`](packages/sdk/package.json), run `bun install`, and merge it.
2. Push a tag with that version: `git tag v0.1.3 && git push origin v0.1.3`.

[`publish.yml`](.github/workflows/publish.yml) checks it and sends it to npm. npm trusts that file by its name, so
renaming it means changing the trusted publisher in the settings of the package too. There is no token.
