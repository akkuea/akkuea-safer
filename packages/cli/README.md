# @akkuea/safer-cli

Shows how close a lending position is to liquidation, and watches a
[safety net](../actions/README.md#the-safety-net) on testnet.

```bash
bun run safer xoxno 7
bun run safer blend G... --target 2
bun run safer xoxno 7 --network mainnet
bun run safer follow G... --network mainnet      # all the loans of an address: tells you when health is low
bun run safer watch safer-net-1.1_10.AAAA…    # sends it when health falls below its limit
```

It writes to you when health gets close to the limit and when it pays, once you ran `bun run safer alerts`.
[How](../../docs/watching.md#alerts).

Watching needs no key: whoever has a safety net can only repay that loan. [Other ways to
watch](../../docs/watching.md).

`bun run safer --help` lists every option. Without `--rpc` it asks [public servers](../../docs/rpc.md).
