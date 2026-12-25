# @akkuea/safer-core

Risk math for a lending position. It knows nothing about any protocol or network: an adapter hands it
a position, and it answers how healthy it is, how far a price can move, and what would fix it.

```ts
import * as safer from '@akkuea/safer-core';

const wad = safer.parseWad;
const position = safer.createPosition({
  // 5000 XLM worth 1000 USD, of which the protocol counts 75%.
  collateral: [
    { market: 'xlm', asset: 'XLM', amount: wad('5000'), value: wad('1000'), weighted: wad('750') },
  ],
  debt: [
    { market: 'usdc', asset: 'USDC', amount: wad('600'), value: wad('600'), weighted: wad('600') },
  ],
});

safer.healthFactor(position); // 1.25
safer.liquidationPoint(position, 'XLM'); // safe down to 0.8 of today's price
safer.repayToReach(position, 'usdc', wad('1.5')); // 100 USDC
safer.depositToReach(position, 'xlm', wad('1.5')); // 1000 XLM
```

Amounts, prices and ratios are `bigint` integers scaled by 10^18, shown above as decimals.
`weighted` is the part of a value that the protocol counts toward health. The adapter computes it
with the protocol's own rounding, which is why the health factor can match the contract exactly.
