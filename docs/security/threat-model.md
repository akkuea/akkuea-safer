# Threat model

Method: STRIDE over the components and trust boundaries in [dataflow.md](dataflow.md). Layer 3 (keeper and reserve) carries the most risk, so it is covered in the most detail.

## Assets

1. User funds in a reserve account (layer 3).
2. User positions on the lending protocols.
3. Alert channel identifiers (Telegram, email, webhook URL).
4. Integrity of what the interface shows (health, prices, simulation results).
5. Keeper availability.

## Actors

User, protocol (trusted for its own contracts, not for its price feeds), RPC providers, our keeper and alerts services, cloud provider, a malicious website, a malicious contributor, a compromised dependency.

## Threats

| ID  | Threat                                                              | STRIDE                 | Component       | Mitigation                                                                                     | Residual                                                 |
| --- | ------------------------------------------------------------------- | ---------------------- | --------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| T1  | Reserve key stolen                                                  | Elevation, Information | Keeper          | KMS or HSM, no key on disk, IAM least privilege, spend alarms, user-chosen caps                | Loss up to the reserve balance. Disclosed to users.      |
| T2  | Keeper bug repays too much or too often                             | Tampering              | Keeper          | Caps in code and config, simulation before send, per-cycle and daily limits, kill switch       | Bounded by caps                                          |
| T3  | Wrong or stale price drives a wrong action                          | Tampering              | Adapter, keeper | Protocol health view as source of truth, price age limits, two RPC providers                   | Oracle lag in a fast move is a protocol trust assumption |
| T4  | RPC returns false data                                              | Spoofing, Tampering    | Adapter         | Cross-check across providers, block action on disagreement                                     | Both providers wrong together                            |
| T5  | Front end modified to show false numbers or a malicious transaction | Tampering              | Web app         | CSP, pinned dependencies, lockfile, signed releases, simulate-and-show before signing          | User signs without reading                               |
| T6  | Phishing site imitates the app                                      | Spoofing               | Users           | Never ask for secret keys, single canonical domain, documentation of the real address          | User education                                           |
| T7  | Alert spam or alert hijack through a user-supplied webhook          | Denial, Tampering      | Alerts          | Validate and rate-limit webhooks, block internal addresses (SSRF), signed payloads             | Low                                                      |
| T8  | Leak of contact identifiers                                         | Information            | Alerts          | Minimal storage, encryption at rest, access logs                                               | Provider compromise                                      |
| T9  | Malicious dependency                                                | Tampering              | Build           | Lockfile, review of updates, dependency review in CI, no install scripts from unknown packages | Zero-day in a trusted package                            |
| T10 | Insider changes keeper limits                                       | Elevation              | Operations      | Two-person review for keeper and key changes, audit log, alerting on config change             | Collusion                                                |
| T11 | Keeper offline during a crash                                       | Denial                 | Keeper          | Redundant instances, heartbeat, public status, users told alerts may stop                      | Not eliminated                                           |
| T12 | Market or protocol paused or frozen                                 | Denial                 | Protocol        | Detect failed simulation, alert user, never retry blindly                                      | Outside our control                                      |
| T13 | Replay or duplicate action on the same position                     | Tampering              | Keeper          | Idempotency key per cycle and position, check state before and after                           | Low                                                      |
| T14 | User funds reserve, then loses access to their own reserve          | Denial                 | Product         | Reserve controlled by the user, revocable keeper signer where possible                         | Under evaluation, see ADR 0002                           |

## Review cadence

Updated when a component is added, before each release that changes the keeper, and after any incident.
