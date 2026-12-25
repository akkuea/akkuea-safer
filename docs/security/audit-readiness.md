# Audit readiness

A checklist an external reviewer can use to see how ready the code is. Each item points to evidence in this repository.

| Item                                                                | Evidence                                                                        | Status                                                |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Repository is organized and understandable                          | [README](../../README.md), [architecture](../architecture.md), workspace layout | Done                                                  |
| Automated tests exist and run in CI                                 | [CI workflow](../../.github/workflows/ci.yml), coverage thresholds              | Done for core and sim                                 |
| Integration tests against the real protocol exist and have been run | [testnet results](../testing/testnet-results.md)                                | Manual runs recorded. Automated adapter tests planned |
| Threat model                                                        | [threat-model.md](threat-model.md)                                              | Done, to be revisited per release                     |
| Data flow diagram with trust boundaries                             | [dataflow.md](dataflow.md)                                                      | Done                                                  |
| Static analysis                                                     | ESLint in CI, CodeQL workflow                                                   | Configured                                            |
| Dependency review                                                   | Dependabot, dependency review workflow, lockfile                                | Configured                                            |
| Secrets scanning                                                    | Hygiene check in the hook and CI                                                | Done                                                  |
| No custom smart contracts                                           | [ADR 0001](../adr/0001-no-custom-contracts.md)                                  | Done by design                                        |
| Key management and keeper operations documented                     | [keeper operations](../keeper-operations.md)                                    | Documented, implementation planned                    |
| Disclosure policy                                                   | [SECURITY.md](../../SECURITY.md)                                                | Done                                                  |

Because there are no contracts of our own, the review that matters most is of the keeper, its key handling and the infrastructure, plus the web app. That scope is listed in the [release checklist](../quality/release-checklist.md).
