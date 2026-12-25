# Testnet results

All on Stellar testnet. Scripts and amounts are test values.

## XOXNO reserve repay (no contract of ours)

- A fresh classic account with a USDC trustline, funded with 8 USDC, repaid 3 USDC of debt on a position it does not own.
- Health factor moved from 1.3927 to 1.5436, debt from 30.676 to 27.676 USDC.
- The same account calling `borrow` or `withdraw` on the position was rejected by the protocol with `NotAuthorized`.
- A repay larger than the reserve balance was rejected.

## Keeper cycle on XOXNO

A keeper with threshold 1.30 and target 1.40 detected health 1.2520 and repaid 3.6384 USDC, reaching 1.4005.

## Not yet tested

- A real price move, mainnet cost and limits, behavior during an oracle lag, deleverage operations, a revocable user-owned reserve with the keeper as an extra signer.
