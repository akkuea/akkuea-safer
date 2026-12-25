# ADR 0008: protocol adapter boundary

Status: accepted

## Context

We support more than one lending protocol and expect more. Each has its own units, risk weights and transaction shapes.

## Decision

Each protocol gets an adapter package with a narrow interface: read a position into the core `Position` model, read the protocol's own health factor, read price age, and build the transactions we are allowed to build. Adapters hold all protocol-specific units and rules, and give every leg a market identifier that is unique within the position (hub and asset on XOXNO, pool and asset on Blend). The core, the simulator, the dashboard and the keeper never import protocol-specific types.

## Consequences

Adding a protocol means adding an adapter and its tests, not touching the rest. The common model may lose protocol detail, which adapters expose through an optional `raw` field for display only.
