# Keeper operations

Applies to layer 3. The keeper is a service we operate, so this is a core part of the product.

## Keys

- Reserve signing keys live in a cloud KMS or HSM. The service requests signatures and never sees key material.
- One reserve per user. A key per user reserve is preferred. If keys are shared across users for cost reasons, the blast radius grows, so the decision needs a security review.
- Separate fee-payer account, funded with a small balance, so the reserve key is not exposed to fee logic.
- Rotation procedure and break-glass procedure are written and rehearsed before launch.

## Safety limits

- Per-user: threshold, target, per-call cap, daily cap, reserve cap.
- Global: maximum total spend per day, maximum actions per hour, automatic pause on anomaly.
- Kill switch that stops all signing within one minute, operable by two people independently.

## Cycle

1. Read positions, oracle price age and reserve balances from two RPC providers. Compare.
2. For each position under its threshold, plan with `planRepay`. If the plan cannot reach the target, alert.
3. Simulate. Abort on any simulation error and alert.
4. Submit, wait for the result, verify the new health factor.
5. Record: time, position, amount, transaction hash, health before and after, reason for any limit.

## Observability

- Public status page with keeper heartbeat and last successful cycle.
- Metrics: cycle duration, RPC errors, oracle age, actions, failures, spend per day.
- Alerts to on-call for: missed heartbeat, repeated failures, spend above 50% of the global cap, provider disagreement.
- Exportable per-user audit log.

## Incident response

Pause signing, notify affected users, rotate keys, publish a post-mortem. See [SECURITY.md](../SECURITY.md).
