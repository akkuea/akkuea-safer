# Architecture decision records

A decision is written down when it is hard to reverse, affects users or money, or someone could reasonably ask "why did you do it this way".

| ADR                                             | Title                                           | Status   |
| ----------------------------------------------- | ----------------------------------------------- | -------- |
| [0001](0001-no-custom-contracts.md)             | No custom smart contracts                       | Accepted |
| [0002](0002-reserve-account-model.md)           | Reserve account model for auto-protect          | Accepted |
| [0003](0003-layered-rollout.md)                 | Layered rollout                                 | Accepted |
| [0004](0004-typescript-monorepo.md)             | TypeScript monorepo and tooling                 | Accepted |
| [0005](0005-data-trust-and-oracle-freshness.md) | Data trust and oracle freshness policy          | Accepted |
| [0006](0006-evaluation-by-simulation.md)        | Evaluate protection by deterministic simulation | Accepted |
| [0007](0007-no-guarantee-language.md)           | No guarantee language                           | Accepted |
| [0008](0008-protocol-adapter-boundary.md)       | Protocol adapter boundary                       | Accepted |

## Template

```
# ADR NNNN: title

Status: proposed | accepted | superseded by NNNN

## Context
## Decision
## Consequences
## Alternatives considered
## How we will know it was right
```

Rules: one decision per file, never rewrite history (supersede instead), link the evidence.
