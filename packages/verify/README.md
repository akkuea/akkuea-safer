# @akkuea/safer-verify

Compares Safer's numbers with the contracts' own, on positions that somebody really holds.
[The results](../../docs/verification.md) are in the documentation.

```bash
bun run judge                                   # 25 claims of the README, in about five minutes
bun run evidence                                # the rescues in the README, without a network
bun run judge --quick                           # without the liquidation, in three or four
bun run judge --testnet                         # without reading any loan of mainnet
bun run verify                                  # testnet
bun run verify --network mainnet --only blend   # one protocol
bun run verify --network mainnet --sample all   # every loan that it finds, and what they owe together
bun run verify:web --network mainnet            # does the web app find them?
bun run verify:rpc                              # how much do the public servers take?
```

- **`judge` is for somebody in a hurry.** It prints PASS or FAIL for each claim, with a ledger or a transaction to
  look up. On testnet it opens its own loans, with free test money and keys that it forgets.
- **It makes loans fall.** One has a safety net and its twin does not. Another falls below 1 by interest alone, and
  somebody opens its liquidation before the safety net arrives.
- **It picks the hard ones.** It looks at many positions, then compares those closest to liquidation
  and the most varied.
- **XOXNO** publishes a health factor, so ours has to equal it in all 18 decimals.
- **Blend** does not, but it refuses whatever would leave health under 1.0000100. We predict the most
  that a user can borrow or withdraw, then ask the pool about that amount and about one unit more.
  Both are simulations. Nothing is signed or submitted.
- **It keeps holders out.** The report numbers the positions, and the recordings replace the holder.

The run fails when a number differs or when a protocol had nothing to compare. It saves what the
network answered for each position that differs and for the most complex one that does not, which is
where the fixtures of the tests come from.

Mainnet takes a few minutes, because it asks a public server and goes slowly. On GitHub it only
runs by hand: Actions, verify, Run workflow.
