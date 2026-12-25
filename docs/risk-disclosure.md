# Risk disclosure

Read this before using any Akkuea Safer feature, and in particular before funding a reserve for auto-protect (layer 3).

## Layers 1 and 2

Akkuea Safer never holds your funds and never signs for you. Information can be wrong or late: prices come from protocol oracles that can lag, and our estimates are models of each protocol's formulas. Always check the numbers shown by the protocol itself before you sign a transaction.

## Layer 3: auto-protect uses a reserve you fund, at your own risk

Auto-protect repays part of your debt automatically from a reserve account. To do that, a key operated by the Akkuea Safer keeper must be able to sign for the reserve. This means:

1. **You are placing funds under a hot key that we operate.** If that key is lost, stolen or misused, the entire reserve balance can be lost. We cannot reverse a Stellar transaction.
2. **The most you can lose to this mechanism is the balance of the reserve.** Choose a reserve size you are willing to lose. Do not fund more than you need for the protection you want.
3. **The keeper cannot borrow from or withdraw from your lending position.** This was tested on XOXNO testnet: a repay-only caller is rejected by the protocol for borrow and withdraw. It does not limit what the reserve key can do with the reserve itself.
4. **Protection is best effort, not a guarantee.** Liquidation can still happen if the price falls faster than the oracle updates, if the network is congested, if the reserve is empty or below the amount needed, if your cap is reached, if the protocol or a market is paused or frozen, if our service or its RPC providers are down, or if a software bug occurs.
5. **We do not reimburse liquidation losses.** Layer 3 reduces risk. It does not insure you.
6. **Smart contract and oracle risk belong to the lending protocol.** The protocol's code, its audits and its price feeds are outside our control.
7. **Software is provided as is,** under the terms of the [Apache License 2.0](../LICENSE), without warranties or conditions of any kind.
8. **Tax, legal and regulatory treatment of your activity is your responsibility.**

Before enabling layer 3 the app must show these points and require explicit acceptance. The acceptance must be recorded with a timestamp and the reserve address.

## What we do to reduce the risk

- Per-user caps and a per-day spending alarm on the keeper.
- Reserve keys held in a key management service, never on developer machines.
- Alerts to you whenever the keeper acts, and when it cannot act.
- Open source keeper and math, and a public status page.
- An independent security review of the keeper and its key handling before mainnet.

## Stopping auto-protect

Layer 3 is not available yet, and how you stop it is not settled. The design under evaluation leaves you in control of the reserve account, with the keeper as a signer you can remove (see [ADR 0002](adr/0002-reserve-account-model.md)). It has not been tested. Layer 3 does not ship until stopping it and recovering the reserve have been tested on testnet, and this section describes the tested steps.
