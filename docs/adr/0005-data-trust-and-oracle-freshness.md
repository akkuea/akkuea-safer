# ADR 0005: data trust and oracle freshness policy

Status: accepted

## Context

Health factor depends on oracle prices. Oracles can lag in a fast market, and lending protocols document this as a trust assumption. Our own formulas are models of the protocol's, and models can be wrong.

## Decision

1. **The protocol's own health factor view is the source of truth.** Our computed value is a cross-check. If the two differ by more than a tolerance, the interface marks the data unreliable and the keeper does not act on our value alone.
2. **Show the age of every price** used in a calculation. Above a limit (set per asset, documented) the dashboard warns and the keeper alerts instead of acting.
3. **Two independent RPC providers** for reads that drive actions. Disagreement blocks action and raises an alert.
4. **Never present stale data as current.** Every figure carries its ledger or timestamp.

## Consequences

More alerts and fewer silent failures. Some actions are delayed or skipped when data is doubtful, which is the intended trade.

## How we will know it was right

Adapter tests compare our health factor to the protocol's on testnet within the stated tolerance, and the keeper's skipped actions are logged with a reason.
