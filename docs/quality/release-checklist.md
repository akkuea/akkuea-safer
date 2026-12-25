# Release checklist

Run for every tagged release. Record the results in the release notes.

## Code

- [ ] `npm run quality` green on the release commit.
- [ ] `npm run bench` run, results within budget.
- [ ] `npm run evaluate` run, results reviewed against the previous release.
- [ ] Dependency audit reviewed (`npm audit` and the dependency review report).
- [ ] CHANGELOG updated.

## Protocol correctness

- [ ] Each adapter's health factor matches the protocol's on testnet and, for mainnet releases, on mainnet positions we own.
- [ ] Protocol versions and contract addresses in configuration verified against the protocols' own sources, with the date recorded.
- [ ] Audit status of each supported protocol re-checked, including anything merged after the audited commit.

## Operations (layers 2 and 3)

- [ ] Alert delivery tested on every channel.
- [ ] Keeper dry run on mainnet with zero funds, logs reviewed.
- [ ] Spend caps, kill switch and rotation procedure tested.
- [ ] Status page and on-call ready.
- [ ] Incident runbook reviewed.

## Layer 3 only

- [ ] External review of keeper and key handling completed and its findings closed or accepted in writing.
- [ ] Stopping auto-protect and recovering the reserve, without our help, tested on testnet and described in the [risk disclosure](../risk-disclosure.md).
- [ ] Risk disclosure and acceptance flow reviewed by legal counsel.
- [ ] Per-user and global caps set for this release.

## When the repository becomes public

- [ ] Private vulnerability reporting enabled, so that the link in [SECURITY.md](../../SECURITY.md) works.
- [ ] Secret scanning and push protection enabled.
- [ ] Code scanning and dependency review confirmed running, and a weekly schedule added to code scanning.
- [ ] Branch protection on `main` requires CI and review.
- [ ] Full history checked with the private hygiene list, not only the current files.

## Communication

- [ ] Release notes list changes, known limits and any change in risk.
- [ ] No guarantee language anywhere (ADR 0007).
