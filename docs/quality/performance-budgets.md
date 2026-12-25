# Performance budgets

Budgets are limits we commit to staying under. "Measured" rows come from the benchmark suite. "Target" rows are budgets for components that do not exist yet and have not been measured.

## Core math (measured)

Environment: Node 22, 4 vCPU cloud sandbox, `npm run bench`. Re-measure on any hardware change. Numbers are mean per call, from the benchmark run on 2026-12-25.

| Operation                                    | Measured               | Budget                |
| -------------------------------------------- | ---------------------- | --------------------- |
| `healthFactor`, 1 and 1 legs                 | about 0.2 microseconds | under 5 microseconds  |
| `healthFactor`, 12 and 12 legs               | about 1.2 microseconds | under 10 microseconds |
| `planRepay`                                  | about 0.6 microseconds | under 10 microseconds |
| `liquidationDrop` (bisection, 80 iterations) | about 30 microseconds  | under 1 millisecond   |

CI does not fail on benchmark noise. Benchmarks run before each release, and a result more than 5 times over budget blocks the release.

## Simulation (measured)

The full evaluation grid (18 rows, 400 paths each, 24 hours at 30 second steps, with and without keeper) runs in about 10 seconds on a comparable machine (measured 2026-12-25). Budget: under 60 seconds, so it stays part of the normal workflow.

## Services (targets, not yet measured)

| Component    | Metric                                                       | Target                                                   |
| ------------ | ------------------------------------------------------------ | -------------------------------------------------------- |
| Alerts       | Time from position crossing a threshold to message delivered | p95 under 90 seconds, excluding the provider's own delay |
| Keeper       | Time from threshold crossing to repay submitted              | p95 under 30 seconds                                     |
| Keeper       | Cycle time for 1000 positions                                | under 60 seconds                                         |
| Dashboard    | Largest contentful paint on a mid-range phone, 4G            | under 2.5 seconds                                        |
| Dashboard    | Time to health factor for an address                         | under 3 seconds                                          |
| API          | p95 latency for a position read                              | under 500 milliseconds                                   |
| Availability | Keeper and alerts, monthly                                   | 99.9%, published on the status page                      |

Each target gets a measurement method and a dashboard before the component ships. A target that cannot be measured is not a target.
