# Engineering standards

## Branches and reviews

- `main` is always releasable. Work on short branches, merge by pull request, squash merges.
- Branch names: `type/short-description`, for example `feat/xoxno-adapter`.
- One approving review for ordinary changes, two for the money path (see [definition of done](../quality/definition-of-done.md)).
- Reviewers read the tests first.

## Code

- TypeScript strict, ESM, Node 22. No `any`. No default exports.
- Pure functions for math. Side effects (network, time, randomness) are passed in, so tests control them.
- Numbers that carry money or risk have named units in their identifiers (`valueUsd`, `amountStroops`).
- Errors are typed and carry context. Never swallow an error on the money path. Fail closed: when unsure, do nothing and alert.
- Logging is structured JSON with no secrets and no full addresses where a short form is enough.
- Configuration comes from the environment and is validated at startup. `.env.example` lists names only.

## Dependencies

- Add a dependency only with a stated reason. Prefer the standard library.
- Pin through the lockfile. Review updates, do not auto-merge major versions.
- No packages with install scripts from unknown publishers.

## Versioning and releases

- Semantic versioning once released. A change in default thresholds or caps counts as a breaking change.
- Releases follow the [release checklist](../quality/release-checklist.md) and are tagged and signed.

## Commits

Conventional commits, one line, starting in lowercase, no trailing period, enforced by the `commit-msg` hook and CI.
