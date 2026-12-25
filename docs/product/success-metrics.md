# Success metrics

Defined before launch so we cannot choose them after the fact.

## Product

| Metric                                 | Definition                                                  | Review                   |
| -------------------------------------- | ----------------------------------------------------------- | ------------------------ |
| Active positions                       | Distinct positions viewed or monitored in the last 30 days  | Weekly                   |
| Alert usefulness                       | Share of alerts followed by user action within 24 hours     | Weekly                   |
| Rescue completion                      | Prepared rescue transactions that were signed and succeeded | Weekly                   |
| Protected positions                    | Positions with layer 3 enabled                              | Weekly                   |
| Liquidations among protected positions | Count, with cause                                           | Per incident and monthly |

## Quality

| Metric                                     | Target                            |
| ------------------------------------------ | --------------------------------- |
| Health factor match with the protocol view | Within tolerance on every release |
| Alert delivery time                        | p95 under 90 seconds              |
| Keeper action time                         | p95 under 30 seconds              |
| Availability                               | 99.9% monthly                     |
| Open critical bugs                         | Zero at release                   |

## Trust

| Metric                                                  | Target                |
| ------------------------------------------------------- | --------------------- |
| Time to acknowledge a security report                   | Under 3 business days |
| Public post-mortem for any incident that affected users | Within 14 days        |
| Claims in public docs without a source                  | Zero                  |

Targets for components that are not built yet are targets, not results.
