# XOXNO Lending

Public source: the protocol's own repository (`rs-lending-xlm`). Notes below come from reading it and from testnet runs. Re-verify before relying on any detail.

- Architecture: hubs and spokes, a controller (the user-facing contract), pools, a position NFT, a curator registry, a swap aggregator.
- Debts are keyed by hub and asset, so one position can owe the same asset in two hubs. The adapter must set `market` from both (see [architecture](../architecture.md)).
- License: the protocol's source is under PolyForm Noncommercial 1.0.0. We call its deployed contracts and do not copy its code into this repository.
- Health factor is a WAD value (1e18) from the controller's `get_health_factor`.
- `repay(caller, account_id, payments)` is permissionless: it authenticates the caller and does not check who owns the account. Verified in the public source, `contracts/controller/src/positions/debt.rs` at commit `f4f4e60`, on 2026-12-25. Excess is refunded to the caller.
- `borrow` and `withdraw` need the owner or an activated position manager. A caller without rights gets `NotAuthorized`.
- `repay_debt_with_collateral`, `swap_debt`, `swap_collateral`, `multiply` and `flash_loan` are for the owner or a position manager.
- Audit: Runtime Verification, delivered November 2026. Nine of ten security findings addressed, one documented. Known trust assumption: push-feed price lag in a fast move.

Testnet controller used in tests: `CCXRWJ6SIU2WPFEGLFGJVITPL57QAYIMIO6OAM2NBGNDQSSCK2FFV3F3`.
