# @akkuea/safer-xoxno

Reads a borrower's account from [XOXNO Lending](https://github.com/XOXNO/rs-lending-xlm).

```ts
import { healthFactor } from '@akkuea/safer-core';
import { snapshot } from '@akkuea/safer-soroban';
import { controllers, readXoxnoAccount } from '@akkuea/safer-xoxno';

const { value } = await snapshot(transport, (view) =>
  readXoxnoAccount(view, { controller: controllers.testnet, account: 7n }),
);
healthFactor(value.position) === value.reportedHealth;
```

- **Two health factors.** `reportedHealth` is the controller's own answer. The position is our
  calculation, needed for what the controller does not answer: at which price it is liquidated, and
  what would fix it. When the two differ, trust neither and find out why.
- **A market is a hub and an asset.** The same asset can be owed in several hubs at different rates.
- **What a liquidation takes** is in `@akkuea/safer-xoxno/liquidation`, which needs no network. It
  leaves out whole units, for collateral that cannot be split.
- **Only the contract's public views are used.** The protocol's source is under a noncommercial
  license, so none of it is copied here.
