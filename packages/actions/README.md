# @akkuea/safer-actions

Repays a loan or adds collateral, now or signed in advance, through the contracts that XOXNO and Blend
already have. **Testnet only.** Nothing in this package can reach mainnet.

```ts
import { callFor, createTestnet, DAY, lookAfter, signNet } from '@akkuea/safer-actions';

const testnet = createTestnet();
const call = await callFor(view, { kind: 'repay', loan, owner, market, units });

// The borrower signs one repayment that lasts a week.
const { auction, ...unsigned } = await testnet.prepareNet(owner, call, 7 * DAY);
const entry = await signNet(unsigned, await wallet.sign(unsigned.payload));
// On Blend, `auction` is the same repayment for once a liquidation has begun. Sign it too, and pass it on.

// Anyone runs this, as often as they like. It repays when health falls below the limit.
await lookAfter(testnet, { entry, limit: parseWad('1.10') });
```

`fallOf` prepares the withdrawal that brings a practice loan down, to see all of it happen.

## The safety net

A Stellar signature can cover one call to one contract, apart from any transaction. So a borrower can sign
`repay` today, and somebody else can put it in a ledger next week and pay the fee.

- **It pays that debt and nothing else.** The signature covers the contract, the loan, the asset and the
  amount. XOXNO and Blend take the money straight from the borrower's wallet.
- **It has a second half on Blend.** Once a liquidation is open, the pool refuses a plain repayment, with error
  1212, and takes one that also calls the liquidation off. Both halves carry one number, so only one ever pays.
- **It works once, and it expires**, 29 days later at most. Stellar enforces both.
- **Nobody holds a key.** Whoever watches a loan holds a signature that is of no use for anything else.
- **`termsOf` reads what was signed**, and refuses anything other than one repayment to a contract that
  we know. So neither side has to trust whoever wrote the net.

What it does not do is in [Risks](../../docs/risks.md#the-safety-net-layer-3-testnet-only).
