# Blend

- Pools are separate contracts. Health factor is computed from collateral and liability tokens, their rates, oracle prices and per-asset collateral and liability factors.
- A repay goes through `submit(from, spender, to, requests)` and needs authorization from the borrower: the contract requires `spender` to authorize, and also `from` when they differ. A third party cannot repay alone. Verified in the public source, `pool/src/contract.rs` of `blend-contracts-v2` at commit `0bf9b74`, on 2026-12-25. Re-verify before launch. Layer 3 is therefore not offered for Blend in v1.
- Layer 1 and 2 work with read access and user-signed transactions.
- A pool oracle exploit in February 2026 shows why feed freshness and market depth must be shown to users.
