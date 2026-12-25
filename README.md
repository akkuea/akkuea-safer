# Akkuea Safer

A non-custodial position manager for lending markets on Stellar. See your risk, get warned early, and act before a liquidation.

> **Status: early development. Not released. Do not use with funds you cannot afford to lose.**

## What it does

Akkuea Safer grows in three layers. Each layer adds capability and risk, and each ships only when the one below it is solid.

| Layer | Name         | What you get                                                                                              | Custody                                                                   |
| ----- | ------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1     | See          | Unified dashboard, health factor, liquidation distance in price terms, stress tests, price feed freshness | None. Read-only.                                                          |
| 2     | Warn and act | Alerts (Telegram, email, webhook) and prepared rescue transactions that you review and sign yourself      | None. You sign.                                                           |
| 3     | Auto-protect | A keeper repays debt from a reserve you fund, when health falls below your threshold, up to your cap      | A capped reserve. **See the [risk disclosure](docs/risk-disclosure.md).** |

Akkuea Safer does not guarantee that a liquidation will be avoided. Prices can move faster than any keeper, oracle or network can react.

## Supported protocols

- **XOXNO Lending** on Soroban: layers 1 to 3.
- **Blend** on Soroban: layers 1 and 2.

Akkuea Safer does not deploy smart contracts of its own. It reads and calls the contracts of the protocols it supports. See [ADR 0001](docs/adr/0001-no-custom-contracts.md).

## Repository layout

```
packages/core        Health factor, rescue planning and stress math. Property tested.
packages/sim         Deterministic simulator that measures protection under stated assumptions
scripts/             Public hygiene guard and its tests
docs/adr/            Architecture decision records
docs/quality/        Test strategy, definition of done, performance budgets, evaluation, release checklist
docs/security/       Security model, threat model, data flow, audit readiness
docs/product/        Vision, differentiation, success metrics
docs/standards/      Engineering and documentation standards
.github/             CI, code scanning, dependency review, templates
```

Planned packages and apps are described in [docs/architecture.md](docs/architecture.md).

## Development

Requires Node 22.13 or later.

```bash
npm install          # also installs the git hooks
npm run quality      # hygiene, format, lint, types, tests with coverage thresholds
npm run evaluate     # regenerate the synthetic evaluation
npm run bench        # micro-benchmarks
```

## Documentation

- [Architecture](docs/architecture.md)
- [Security model](docs/security/model.md)
- [Risk disclosure](docs/risk-disclosure.md)
- [Keeper operations](docs/keeper-operations.md)
- [Roadmap](docs/roadmap.md)
- [Testnet results](docs/testing/testnet-results.md)

## Security

Report vulnerabilities privately. See [SECURITY.md](SECURITY.md).

## License

[Apache License 2.0](LICENSE). See also [NOTICE](NOTICE).
