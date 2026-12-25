# Evaluation methodology

How we judge whether Akkuea Safer works, and how we avoid fooling ourselves.

## Questions and evidence

| Question                                                          | Evidence                                                                  | Status                                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Is our health factor math right?                                  | Property tests, and adapter tests against the protocol's own view         | Property tests done, adapters planned                                      |
| Does the repay plan reach its target?                             | Unit and property tests                                                   | Done                                                                       |
| How often does protection avoid liquidation, and when can it not? | Seeded simulation with stated assumptions                                 | Done (synthetic), see [results](evaluation-results.md)                     |
| Does it work on a real position?                                  | Testnet end-to-end runs                                                   | Done for XOXNO repay, see [testnet results](../testing/testnet-results.md) |
| Does it work with real prices and real latency?                   | Replay of historical price and oracle data, then a monitored mainnet beta | Planned                                                                    |
| Is the service reliable?                                          | Uptime, missed-cycle and action-failure metrics on a public status page   | Planned                                                                    |

## Honesty rules

1. Every result states its assumptions next to the numbers.
2. Synthetic results are labeled synthetic. They are never quoted as market results.
3. Report failures and limits as prominently as successes. The results table includes the cases where protection fails.
4. Fix seeds and publish them. Anyone can reproduce.
5. Do not tune the model until the result looks good. Changes to assumptions are made in a pull request with the reason.
6. When data from a real run disagrees with the model, the model is wrong until shown otherwise.

## Metrics we track once live

- Positions protected and actions taken.
- Liquidations among protected positions, with the cause (cap, reserve, gap, stale data, outage).
- Time from threshold crossing to repay.
- False alerts and missed alerts, reviewed weekly.
- Cost per action and per active position.
