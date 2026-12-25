# ADR 0006: evaluate protection by deterministic simulation

Status: accepted

## Context

We cannot test protection against real market crashes on testnet, and a claim like "protects you from liquidation" is easy to make and hard to defend.

## Decision

- Maintain a seeded, reproducible simulator (`packages/sim`) that replays price paths against the keeper logic, including oracle delay and gap crashes.
- Publish the assumptions and the limits with every result (`docs/quality/evaluation-results.md`). Results are model outputs and are labeled as such.
- Use the same planning code (`packages/core`) in the simulator and in the keeper, so a regression in one shows up in the other.
- When real data is available (price history, protocol events), add a replay mode and report it separately from synthetic results.

## Consequences

We can state, with evidence, where protection works and where it cannot (for example a gap faster than the oracle). The simulator is a regression guard, not a promise.

## How we will know it was right

Results are reproducible by anyone from the seed, and product claims in the README match the evaluation document.
