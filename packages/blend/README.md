# @akkuea/safer-blend

Reads a borrower's position from a [Blend v2.1](https://docs.blend.capital) pool.

```ts
import { pools, readBlendAccount } from '@akkuea/safer-blend';
import { healthFactor } from '@akkuea/safer-core';
import { snapshot } from '@akkuea/safer-soroban';

const { value } = await snapshot(transport, (view, ledger) =>
  readBlendAccount(view, ledger, { pool: pools.testnet[0], user }),
);
healthFactor(value.position);
```

- **The health factor is ours.** Blend does not publish one, so this package repeats the pool's own
  steps with the same rounding. The tests include the contract's own test vector.
- **Prices are as strict as the pool's.** A missing price, or one more than a day old, throws
  `PriceUnavailableError`, because the pool would refuse to act on it too.
- **What a liquidation takes** is in `@akkuea/safer-blend/liquidation`, which needs no network. It is
  an auction, so the answer depends on when somebody takes it.
- **Only v2.1.** Its pools run the same
  [code](https://github.com/blend-capital/blend-contracts-v2) as those of v2, with another backstop
  behind them. [Why we leave v2 out](../../docs/decisions.md#9-only-the-newest-version-of-blend).
- **Only collateral counts.** Supply that the user did not enable as collateral is left out.
