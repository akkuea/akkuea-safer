# ADR 0002: reserve account model for auto-protect

Status: accepted

## Context

Layer 3 needs funds available to repay debt without a user prompt, without a contract of ours.

## Decision

The user funds a separate reserve account with a capped amount of the debt asset. The keeper holds a signing key for that account. The reserve is not the user's main wallet and has no rights on the lending position.

## Consequences

- Maximum loss from our key is the reserve balance, which the user chooses.
- We take operational custody risk for that balance. This requires KMS key storage, spending caps, monitoring and a prominent [risk disclosure](../risk-disclosure.md) with recorded acceptance.
- Options to evaluate before launch: the user keeps the master key and adds our key as a revocable signer, several small reserves, pre-authorized transactions.
