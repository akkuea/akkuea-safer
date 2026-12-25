# @akkuea/safer-soroban

Read-only contract calls for the protocol adapters.

```ts
import { decode, rpcTransport, snapshot } from '@akkuea/safer-soroban';

const { ledger, value } = await snapshot(rpcTransport({ url, networkPassphrase }), async (view) => {
  const oracle = await view({ contract: pool, method: 'get_config' }, config);
  return view({ contract: oracle, method: 'decimals' }, decode.u32);
});
```

- **`snapshot`** makes every read inside it see one ledger, and starts over if the network moves on.
- **`decode`** checks the shape of each answer. A contract that changes fails with the path of the
  field that no longer fits, not with a wrong number.
- **`encode`** builds arguments, with the field order that the network insists on.
- **`rpcTransport`** respects the limits of a public server. Its `limits` say how many requests to
  send at once and per second, and it tries again when the server is too busy.
- **`recorder` and `replay`** save what a snapshot saw and repeat it offline. The adapter tests run on
  recorded ledgers.

Nothing here can sign or submit a transaction.
