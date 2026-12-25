# Contributing

Thanks for your interest. This project handles real money risk, so we keep the bar high.

## Ground rules

- Open an issue before a large change so we can agree on the approach.
- Keep pull requests small and focused. One logical change per pull request.
- Every behavior change needs a test. Math in `packages/core` needs tests for edge cases, not only the happy path.
- No smart contracts of our own. See [ADR 0001](docs/adr/0001-no-custom-contracts.md).
- Never touch real funds or keys. Tests use generated keys and testnet only.
- A change that can move user funds (keeper, transaction builders, caps, thresholds) needs tests for its failure modes, a written risk note in the pull request, and a second reviewer.
- Never state an unverified claim. Numbers, audit statements and protocol behavior trace to a test, a source or a measurement. If unverified, say so.
- Do not copy code from other projects unless its license is compatible with Apache-2.0 and the origin is recorded in [NOTICE](NOTICE). The source of some supported protocols is not.
- Public text describes the product only. Do not put internal, administrative or business context in code, docs, commits, issues or pull requests. `npm run hygiene` checks this and runs in CI. If it flags something, remove the text. Do not weaken the check.
- Never commit secrets, keys, or `state.json` style files. Use `.env.example` for configuration names.
- Write in English. Avoid em dashes in docs and comments.

## Commits and pull requests

- Conventional commits, one line, starting in lowercase, no trailing punctuation, for example `feat(core): add liquidation drop search`.
- A pull request must pass CI: hygiene, format, lint, types, tests with coverage and a reproducible evaluation.
- Explain what changed, why, and how you tested it. For anything that could move user funds, explain the failure modes.

## Local setup

```bash
npm install
npm run quality
```

See also [engineering standards](docs/standards/engineering-standards.md) and the [definition of done](docs/quality/definition-of-done.md).

## License of contributions

Contributions are accepted under the [Apache License 2.0](LICENSE), as its section 5 describes.

## Code of conduct

Be respectful. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
