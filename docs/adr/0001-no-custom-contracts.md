# ADR 0001: no custom smart contracts

Status: accepted

## Context

A position manager that automates actions needs authority over user funds. On Soroban this is usually done with a smart account policy or a helper contract. Any contract we deploy carries audit cost, upgrade risk and a direct risk to users.

## Decision

Akkuea Safer deploys no smart contracts of its own. It calls the contracts of the supported protocols and uses ordinary Stellar accounts.

## Consequences

- Smaller attack surface and no contract audit to maintain.
- Some features are out of reach. Automation that needs the borrower's authorization (Blend repay) is manual. Deleverage and collateral swaps on XOXNO require the owner's authorization or a protocol-approved position manager.
- Revisit only with an independent audit and a written threat model.

## Evidence

Testnet work showed that a plain account with no contract can repay XOXNO debt because repay is permissionless, and cannot borrow or withdraw. See [testnet results](../testing/testnet-results.md).
