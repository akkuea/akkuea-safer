---
title: 'The Stellar servers that Safer asks'
sidebarTitle: 'Stellar servers'
description: 'The four public RPC servers that Safer reads Stellar through, in order, how many requests each one took when we measured, and what happens when one fails.'
---

Safer reads Stellar through public RPC servers that need no account. It asks the first one, and the next
one when that fails. [Why](./decisions.md#11-several-public-servers-in-order).

| Order | Server     | Run by                | We send it, at most |
| ----- | ---------- | --------------------- | ------------------- |
| 1     | Gateway    | Gateway.fm            | 20 requests/s       |
| 2     | Ankr       | Ankr                  | 15 requests/s       |
| 3     | SorobanRPC | Its site does not say | 4 requests/s        |
| 4     | Lightsail  | Lightsail Network     | 4 requests/s        |

## What each one takes

Measured twice on 29 December 2026, from a GitHub runner, with the calls that a lookup makes. Each rate
was held for ten seconds, and the climb stopped when a server began to refuse.

| Server     | Answered everything up to | Began to refuse at               | One minute without a refusal | Usual answer   |
| ---------- | ------------------------- | -------------------------------- | ---------------------------- | -------------- |
| Gateway    | 25/s                      | 35/s: 302 answered, 48 refused   | 10/s, 600 of 600             | 0.13 to 0.18 s |
| Ankr       | 20/s                      | 25/s: 216 of 250, and 250 of 250 | 10/s, 600 of 600             | 0.11 to 0.15 s |
| SorobanRPC | 6/s                       | 8/s: 73 of 80, and 79 of 80      | 4/s, 240 of 240              | 0.16 to 0.21 s |
| Lightsail  | 6/s                       | 8/s: 72 of 80, and 76 of 80      | 4/s, 240 of 240              | 0.17 to 0.19 s |

SorobanRPC refused 125 of 360 when 6/s went on for a minute.

Four more are listed on
[developers.stellar.org](https://developers.stellar.org/docs/data/apis/rpc/providers) as open, and do not
serve us:

- **OnFinality** refused seven of eight calls and asked for a key.
- **Tatum** says that it takes five calls a minute without a key. It answered those five.
- **Nodies** and **Liquify** answered "not found" at the addresses that the list gives.

## Whether one can stand in for another

- **They agree.** The four gave the same answer about the same ledger, 20 times out of 20.
- **They keep up.** Asked 40 times at once which ledger is the latest, none was more than one behind.
- **A read survives.** Gateway was cut off before a lookup and after three of its calls. Both times the
  others finished the loan, in 1.4 s, with the health factor that XOXNO's contract gives.

The tests go further. They cut the first server off at every single call of a lookup, and make it refuse,
hang, disappear, answer nonsense and stop at an old ledger.

## What this does not say

- The limits are by IP address, and we measured from one. A host that shares its addresses with others,
  like Vercel, may get less.
- Nobody promises us these servers. They can change their limits or close without telling us.

`bun run verify:rpc` measures them again. On GitHub it runs by hand: Actions, verify, Run workflow, with
`rpc` chosen.
