# Akkuea Safer

Shows people who borrow on Stellar how close they are to liquidation, and what would move them away
from it. It reads [XOXNO Lending](https://github.com/XOXNO/rs-lending-xlm) and
[Blend v2.1](https://docs.blend.capital), straight from their contracts.

> Early development. Read-only, not released, not audited.

![The web app on an invented loan: XLM can fall 3.2% before liquidation starts, and repaying 484 USDC would raise that to 33.3%](docs/images/loan.jpg)

```console
$ bun run safer xoxno 127
XOXNO account 127 on testnet
Ledger 6436257, 2026-12-25 13:22 UTC

Health 1.1203, same as the protocol

            Asset       Amount      Value  Counts as    Price  Price age
Collateral  XLM    12,643.7372  $1,498.42  $1,125.61  $0.1185      7 min
Debt        USDC    1,004.9980  $1,004.69  $1,004.69  $0.9996       17 h

Liquidation starts if one of these happens
  XLM falls 10.7%, to $0.1057
  USDC rises 12.0%, to $1.1200

Any one of these brings health to 1.50
  repay 254.3605 USDC
  add 4,284.4466 XLM
```

That is a real account on testnet. On all 72 positions compared so far, 32 of them on mainnet, Safer
reached the same answer as the contracts.
[How we know, and what it does not prove](docs/verification.md).

## Use it

With [Bun](https://bun.com) 1.4 or later:

```bash
bun install
bun run safer xoxno <account number>
bun run safer blend <address>
bun run safer --help
```

The command reads testnet unless you add `--network mainnet`. For the web app, on mainnet:

```bash
bun run web        # then open http://localhost:3000
```

Neither asks for a key, and neither can sign anything.

## How it is built

| Package                               | What it does                                                   |
| ------------------------------------- | -------------------------------------------------------------- |
| [core](packages/core/README.md)       | Risk math on exact integers. Knows no protocol and no network. |
| [soroban](packages/soroban/README.md) | Reads contracts so that every value comes from one ledger.     |
| [xoxno](packages/xoxno/README.md)     | Turns a XOXNO account into a position for `core`.              |
| [blend](packages/blend/README.md)     | Turns a Blend position into one for `core`.                    |
| [cli](packages/cli/README.md)         | The command above.                                             |
| [web](packages/web/README.md)         | The web app, and the small server that reads for it.           |
| [verify](packages/verify/README.md)   | Compares the numbers with the contracts, on both networks.     |

## More

- [Decisions](docs/decisions.md): what we chose, and what it costs
- [Risks](docs/risks.md): what can go wrong for a user
- [Servers](docs/rpc.md): which ones we ask, how much they take, and what happens when one fails
- [Contributing](CONTRIBUTING.md) and [security policy](SECURITY.md)

Licensed under [Apache-2.0](LICENSE).
