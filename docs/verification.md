# Verification

A health factor that is almost right is wrong: the last digits decide who gets liquidated. So Safer
is compared with the contracts themselves, on positions that real testnet accounts hold.

## Result

25 December 2026, ledgers 6436250 to 6436273.

| Protocol | Positions | Equal | How they were compared                                      |
| -------- | --------- | ----- | ----------------------------------------------------------- |
| XOXNO    | 20        | 20    | Our health factor and the controller's, in all 18 decimals  |
| Blend    | 20        | 20    | The largest borrow that the pool accepts, to one token unit |

Blend publishes no health factor. But it refuses a borrow that would leave health under 1.0000100,
so the largest one it accepts gives its arithmetic away. We predict that amount, and ask the pool
about it and about one unit more. For borrower `CAUQ…772M` we predicted 50.2731298 USDC. The pool
accepted 50.2731298 and refused 50.2731299. These are simulations: nothing is signed or submitted.

## What it does not show

- **Mainnet.** No mainnet position has been read yet.
- **Trouble.** The lowest health in the sample is 1.12. Nobody was close to liquidation or past it.
- **Variety on Blend.** Every position had one collateral and one debt. For several reserves with
  different decimals, we rely on the contract's own test vector, which the unit tests reproduce.
- **Fresh prices.** Some testnet prices were 17 hours old. XOXNO still accepted them.

A few minutes earlier the pool gave no answer for four of the Blend positions, because it was at its
utilization limit and refused every borrow. The tool counts such a case as inconclusive, not as equal.

## Repeat it

```bash
bun run verify
```

Or on GitHub: Actions, testnet, Run workflow. It never runs by itself. Three of the recorded
positions are fixtures of the unit tests, so every change is checked against them offline.
