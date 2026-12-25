# Decisions

Each entry is a choice that would be expensive to reverse. Newest last. To change one, add a new
entry that replaces it.

## 1. No smart contracts of our own

Safer reads and calls the contracts of the protocols it supports. A contract of ours would need
audits, upgrades and user trust that we have not earned, and it would put users at risk from our code.

This costs us features. Blend requires the borrower's authorization to repay a debt, so Safer cannot
repay a Blend loan on a user's behalf.

## 2. Three layers, in order

| Layer      | What it does                                                        | Who signs                 |
| ---------- | ------------------------------------------------------------------- | ------------------------- |
| 1. See     | Health, distance to liquidation, what-if prices, age of every price | Nobody                    |
| 2. Act     | Alerts, and a rescue transaction ready to sign                      | The user                  |
| 3. Protect | Repays debt from a capped reserve that the user funds               | A key that Safer operates |

A layer starts only when the one before it is accurate on real positions. Layer 3 covers XOXNO only,
because of decision 1, and requires the user to accept the [risks](risks.md) first.

## 3. The contract is right, and we are not

Where a protocol publishes a health factor, that value wins, and ours is a cross-check. A difference
is a bug or stale data, and the user is told. Where a protocol publishes none, our arithmetic must
follow the contract's own, including the direction of every rounding.

We [compare both on real positions](verification.md) before trusting either adapter.

## 4. Every figure carries its ledger

A position is read at a single ledger. Values from different ledgers are never mixed, and every price
is shown with its age. An old price is a risk of its own.

## 5. No promises

Nothing we publish says that Safer prevents liquidation. Prices can move faster than any oracle,
network or keeper.
