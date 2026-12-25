# Security model

## Assets and trust

| Asset                   | Who can touch it                                 | Worst case                                                                                  |
| ----------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| User's lending position | Only the user (layers 1 to 3)                    | The keeper has no rights on the position beyond repaying debt, which XOXNO allows to anyone |
| Reserve (layer 3)       | The reserve key held by the keeper, and the user | Loss of the reserve balance if the key is compromised                                       |
| Alert contact data      | Our alerts service                               | Leak of Telegram or email identifiers                                                       |

## Threats and mitigations

| Threat                                | Mitigation                                                                                                                         |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Reserve key theft                     | Key in a cloud KMS or HSM, no key material on disk, strict IAM, per-user and global daily spend alarms, small user-chosen caps     |
| Keeper bug repays too much            | Hard caps in code and in configuration, simulate before send, a maximum per cycle and per day, kill switch                         |
| Stale or manipulated price            | Show feed age, refuse to act on data older than a limit, alert instead, never trust our own math over the protocol's health factor |
| RPC outage or wrong data              | Two independent RPC providers, cross-check, alert when they disagree                                                               |
| Griefing through our own transactions | Repay only reduces the user's debt, so a wrong repay costs the reserve, not the position                                           |
| Front-end compromise                  | Pinned dependencies, lockfile, CI checks, signed releases, content security policy                                                 |
| Phishing of users                     | Never ask for secret keys, only signatures in the user's wallet                                                                    |
| Insider risk                          | Two-person review for keeper and key changes, audit log                                                                            |

## Dependencies on protocol security

XOXNO Lending has a public audit by Runtime Verification (report in the protocol's repository, dated November 2026). It lists nine of ten security findings as addressed. One finding concerns a two-source price that can lag a fast market move and delay liquidation, which XOXNO documents as a trust assumption on its push feeds. Akkuea Safer cannot remove that exposure. It shows feed age so users can see it.

Blend has its own audits and history. A pool oracle exploit on a Blend pool in February 2026 shows that oracle risk is real for every lending market on Stellar.

## Before mainnet

- External review of the keeper, key handling and infrastructure.
- Penetration test of the web app.
- Incident runbook and an on-call rotation.
- Published disclosure policy (see [SECURITY.md](../../SECURITY.md)).
- Legal review of terms, the layer 3 acceptance flow and the regulatory position in target markets.
