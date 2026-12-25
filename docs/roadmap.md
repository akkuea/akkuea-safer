# Roadmap

Dates are targets, not promises.

| Phase                | Output                                                                                                               | Exit criteria                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 0. Foundations       | Repository, core math, docs, CI                                                                                      | Core math tested against real protocol numbers                                   |
| 1. See               | Protocol adapters, dashboard, stress tester, shareable read-only view, mainnet read-only                             | Numbers match the protocols' own health factor on testnet and mainnet            |
| 2. Warn and act      | Alerts, prepared rescue transactions, wallet signing                                                                 | Rescue works end to end on mainnet with small amounts                            |
| 3. Auto-protect beta | Reserve keeper for XOXNO, invite-only, small caps, risk acceptance flow                                              | External keeper review done, status page live, hardening tested                  |
| 4. Expand            | Deleverage and collateral swap where the protocol supports position managers, public API for wallets, more protocols | Depends on protocol-side support and, for any new contract, an independent audit |

## Not planned for v1

- Our own smart contracts or smart account policies.
- Custody of funds beyond the capped reserve.
- Automation of operations that can borrow or withdraw.
- Guarantees against liquidation.

## Quality work planned

- Mutation testing for `packages/core`.
- Automated adapter tests against testnet.
- Replay of historical price and oracle data in the simulator.
- Public status page and metrics before layer 3.
