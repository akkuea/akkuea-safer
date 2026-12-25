# Test strategy

## Pyramid

| Level      | Tool                                | What it proves                                                           | Gate                                     |
| ---------- | ----------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------- |
| Unit       | Vitest                              | Each function behaves on normal and edge inputs                          | Required, coverage thresholds            |
| Property   | fast-check                          | Math invariants hold on thousands of random inputs                       | Required for `packages/core`             |
| Simulation | `packages/sim`                      | Keeper logic against seeded price paths, including gaps and slow oracles | Required for keeper logic changes        |
| Adapter    | Vitest against Stellar testnet      | Our health factor matches the protocol's own                             | Required for each adapter before release |
| End to end | Testnet scripts and a scheduled run | Alert, rescue and reserve repay work on a real position                  | Required before each release             |
| Mutation   | Planned                             | Tests fail when the code is changed                                      | Planned for `packages/core`, see roadmap |

## Rules

- A bug fix starts with a failing test.
- Coverage thresholds are in each package's `vitest.config.ts` and only go up. Core: 95% lines, 90% branches. Sim: 95% lines, 85% branches.
- Tests are deterministic. Random inputs use seeds, and failures print the seed.
- No test touches mainnet or real keys. Testnet tests use generated accounts and tolerate faucet or RPC outages by skipping with a clear message, never by passing silently.
- Money-path code needs a negative test for every limit it enforces (cap, reserve, threshold, stale data).

## Invariants the core must keep

- Health factor is positive and finite when there is debt, infinite when there is none.
- Repaying debt never lowers health. Adding collateral never lowers health.
- An uncapped repay plan reaches its target unless the debt leg is too small.
- A larger price drop of collateral never raises health.
- The computed liquidation drop puts health at 1 within tolerance.

These are encoded in `packages/core/test/properties.test.ts`.
