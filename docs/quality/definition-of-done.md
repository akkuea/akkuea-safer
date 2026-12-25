# Definition of done

A change is done when every item that applies is true.

## Always

- [ ] `npm run quality` passes locally and in CI.
- [ ] Tests cover new behavior and its failure cases.
- [ ] Docs updated where behavior or numbers changed.
- [ ] No secrets, no non-public context, no em dashes (the hygiene check passes).
- [ ] Commit messages follow the convention.
- [ ] Copy follows ADR 0007: no guarantee language.

## Money path (keeper, transaction builders, caps, thresholds)

- [ ] A written risk note in the pull request: what can go wrong, how much, how it is limited.
- [ ] Negative tests for every limit.
- [ ] Simulation run shows no regression in `docs/quality/evaluation-results.md` (regenerate with `npm run evaluate` and review the diff).
- [ ] Second reviewer.
- [ ] Testnet run recorded.

## User interface

- [ ] Every number shows its source and age.
- [ ] Every action shows a simulation result and the expected health before signing.
- [ ] Accessible: keyboard use, labels, contrast checked.
- [ ] Layer 3 flows show the risk disclosure and record acceptance.

## Release

See [release-checklist.md](release-checklist.md).
