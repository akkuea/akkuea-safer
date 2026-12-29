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

## Commits

[Conventional Commits](https://www.conventionalcommits.org), one logical change each, and every commit
passes `check` on its own. The body says why when the subject does not.
