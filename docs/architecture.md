# Architecture

## Principles

1. **No smart contracts of our own.** We call the contracts of the protocols we support. See [ADR 0001](adr/0001-no-custom-contracts.md).
2. **Non-custodial first.** Layers 1 and 2 hold nothing. Layer 3 holds only a user-funded, capped reserve. See [ADR 0002](adr/0002-reserve-account-model.md).
3. **Simulate before you act.** Every transaction is simulated and its expected result shown before it is signed or submitted.
4. **Fail loudly.** When we cannot protect a position, we say so.
5. **Open and verifiable.** Math and keeper logic are public. Every action leaves an on-chain trace.

## Components

```
                +------------------+
  user wallet ->|   apps/web       |  dashboard, stress test, rescue builder
                +--------+---------+
                         | uses
                +--------v---------+      +------------------+
                | packages/core    |      | apps/alerts      |  thresholds -> Telegram, email, webhook
                | health, rescue,  |<-----+------------------+
                | stress math      |
                +--------+---------+      +------------------+
                         ^                | apps/keeper      |  layer 3 only
                         | uses           | reserve repay    |
        +----------------+-----+          +--------+---------+
        |                      |                   |
+-------+--------+   +---------+------+            |
| protocol-xoxno |   | protocol-blend |<-----------+ (read only for Blend)
+-------+--------+   +---------+------+
        |                      |
   Soroban RPC            Soroban RPC
        |                      |
   XOXNO contracts       Blend contracts
```

Status: `packages/core` and `packages/sim` exist today. Other items are planned.

## Packages and apps

| Path                      | Role                                                                           | Status              |
| ------------------------- | ------------------------------------------------------------------------------ | ------------------- |
| `packages/core`           | Protocol-agnostic position model, health factor, rescue planning, stress tests | Implemented, tested |
| `packages/protocol-xoxno` | Reads positions and market data, builds repay transactions                     | Planned             |
| `packages/protocol-blend` | Reads positions, builds user-signed rescue transactions                        | Planned             |
| `apps/web`                | Dashboard and rescue flow                                                      | Planned             |
| `apps/alerts`             | Threshold evaluation and delivery                                              | Planned             |
| `apps/keeper`             | Layer 3 reserve keeper                                                         | Planned             |

## Data model

A position is a list of collateral legs and debt legs with a market, an asset, a USD value and a risk weight (see `packages/core/src/types.ts`). The market says where the leg lives and is what a rescue targets. The asset says what is priced and is what a stress test moves. They are separate because the same asset can be borrowed in more than one market. Each protocol adapter converts its own data into this model, then compares the computed health factor with the protocol's own health factor view. A mismatch above a tolerance marks the data as unreliable and the interface must say so.

## Layer 3 flow (XOXNO)

1. The user creates a reserve account and funds it with the debt asset, up to a chosen cap.
2. The user sets a threshold and a target health factor.
3. The keeper reads the position's health factor on every cycle and the oracle's price age.
4. Below the threshold, it computes the repay amount with `planRepay`, in the market of the debt, limited by the cap and the reserve balance.
5. It simulates, then submits `repay` signed by the reserve key. Repay is permissionless on XOXNO, so the reserve needs no rights on the position.
6. It records the action, notifies the user, and stops once the target is reached.
7. If it cannot reach the target (cap, empty reserve, stale price, frozen market, RPC failure), it alerts the user instead.

## Why Blend is manual in v1

Blend requires the borrower's authorization for a repay. Automating it would need a custom smart account policy, which breaks ADR 0001. Blend positions get layers 1 and 2.
