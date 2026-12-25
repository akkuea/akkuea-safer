# @akkuea/safer-verify

Compares Safer's numbers with the contracts' own, on every testnet position it finds up to a limit.

```bash
bun run verify --out verification
```

- **XOXNO** publishes a health factor, so ours has to equal it in all 18 decimals.
- **Blend** does not, but it refuses any borrow that would leave health under 1.0000100. We predict
  the largest borrow that it accepts, then ask the pool about that amount and about one unit more.
  Both are simulations. Nothing is signed or submitted.

The run fails when a number differs or when a protocol had nothing to compare. It saves what the
network answered for each position, which is where the fixtures of the adapter tests come from.

On GitHub it only runs by hand: Actions, testnet, Run workflow. The log includes the recordings.
