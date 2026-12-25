# How Akkuea Safer is different

We compare on properties, not names. Each row is a property we can check and defend.

| Property                                     | What we do                                                               | How it is verified                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Works across more than one lending protocol  | Adapters behind a common position model                                  | Adapter tests against each protocol's own health view                        |
| No contracts of our own                      | Calls the protocols' contracts only (ADR 0001)                           | Repository contains no contract code                                         |
| Treats price freshness as a first-class risk | Shows price age, refuses to act on stale data (ADR 0005)                 | Unit tests and keeper logs                                                   |
| States where protection fails                | Published evaluation includes gap crashes and slow oracles               | [evaluation results](../quality/evaluation-results.md), reproducible by seed |
| Bounded automation                           | User-chosen reserve and caps, kill switch, spend alarms                  | Keeper tests, [security model](../security/model.md)                         |
| Verifiable actions                           | Every action leaves a transaction and an audit entry the user can export | Testnet runs, audit log design                                               |
| Clear risk disclosure                        | Layer 3 requires explicit, recorded acceptance                           | [risk disclosure](../risk-disclosure.md)                                     |
| Open source and reproducible                 | Apache-2.0, deterministic simulator, public CI                           | The repository                                                               |

Anything not in this table is not a claim we make.
