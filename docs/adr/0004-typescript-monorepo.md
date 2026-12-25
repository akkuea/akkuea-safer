# ADR 0004: TypeScript monorepo and tooling

Status: accepted

## Context

The product is a web app, a keeper service and an alerts service that share position math and protocol access. The Stellar JavaScript SDK is the most complete client for Soroban reads and transaction building.

## Decision

- One repository, npm workspaces, TypeScript in strict mode, Node 22.
- Shared logic lives in packages (`core`, `sim`, later protocol adapters). Apps stay thin.
- Vitest for tests and benchmarks, fast-check for property tests, ESLint with typescript-eslint, Prettier.
- ESM only. No build tool beyond `tsc` for libraries.
- Quality gates are enforced in CI and in local git hooks.

## Consequences

- One language across the stack lowers the cost of review and onboarding.
- Floating point is used for risk estimates. Anything that decides an on-chain amount must be re-derived from protocol integer values and checked by simulation before sending (see ADR 0005).

## Alternatives considered

- Rust for the keeper: stronger types for money, but a second toolchain and slower iteration. Revisit if the keeper grows.
- Separate repositories per app: more ceremony, harder to keep the math in one place.

## How we will know it was right

Time to first green pull request for a new contributor, and zero cases of the same formula implemented twice.
