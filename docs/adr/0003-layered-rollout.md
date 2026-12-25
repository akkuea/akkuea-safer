# ADR 0003: layered rollout

Status: accepted

## Decision

Ship in three layers: see, warn and act, auto-protect. A layer ships only when the one below it is accurate and stable.

## Rationale

Layer 1 carries no custody and builds the data and trust the others need. Layer 2 proves rescue transactions end to end with the user in control. Layer 3 adds automation, and with it custody risk, so it comes last.
