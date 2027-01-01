---
title: 'The command line'
description: 'The safer command reads a loan on XOXNO or Blend, follows it and tells you when it is close, and watches a safety net on testnet. Every option, what it prints and what its exit code means.'
---

There are two ways to have the command. They run the same code.

```bash
bun safer --help               # in a copy of the repository, with Bun
npx @akkuea/safer --help       # anywhere, with Node.js 22.12 or later
```

## Read a loan

```bash
bun safer xoxno 8 --network mainnet            # an account on XOXNO, by its number
bun safer blend G… --network mainnet           # an address on Blend
bun safer blend G… --target 2                  # suggest what brings health to 2
```

It prints the health factor and the ledger that it is from, what the loan holds and owes with the age of each price, the
price of each asset at which liquidation starts, and what to repay or to add. **Without `--network` it reads testnet.**

## Watch a safety net

```bash
bun safer watch safer-net-1.1_10.AAAA…          # until it is sent, expires or was cancelled
bun safer watch safer-net-1.1_10.AAAA… --once   # one look, for something else to repeat
```

Give it both nets of a loan that [pays in two steps](./safety-net.md#in-two-steps), in any order, and it looks at the highest limit first.

It needs no key. It sends the net when health is below its limit, and pays the fee from an account that it makes on
testnet. [Other ways to watch, and how often](./watching.md).

Once you ran `bun safer alerts`, it also [writes to you](./watching.md#alerts) when the limit is close and when the net
pays.

## Follow a loan

```bash
bun safer follow G… --network mainnet                      # all the loans of an address, until you stop it
bun safer follow xoxno 8 --network mainnet --warn 1.3      # a single loan
bun safer follow blend G… --network mainnet --once         # one look, for something else to repeat
```

It reads them again and again, prints their health, and [writes to you](./watching.md#follow-a-loan-on-mainnet-too) when one is low. It signs nothing, so it works
for real loans. It never prints whose loans they are.

## Set up the alerts

```bash
bun safer alerts
```

It asks for the token of a Telegram bot of yours, finds your private chat with it, and sends a message there. [The three
steps](./watching.md#to-you-alone-with-telegram), and how to use something else than Telegram.

## Options

| Option              | What it does                                          | Without it                                                                   |
| ------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| `--network <name>`  | `testnet` or `mainnet`. Watching is always on testnet | `testnet`                                                                    |
| `--rpc <url>`       | The Stellar RPC server to read a loan from            | [Public ones](./rpc.md)                                                      |
| `--pool <address>`  | A Blend pool, when it is not the default one          | [Fixed v2.1](./verification.md#the-contracts-that-it-uses), or the test pool |
| `--target <health>` | The health to suggest a way back to                   | 1.5                                                                          |
| `--every <seconds>` | How often to look                                     | 15, or 60 to follow a loan                                                   |
| `--once`            | Looks a single time                                   |                                                                              |
| `--warn <health>`   | Tells you when health is below this                   | 1.25, or a twentieth above the limit of a net                                |

## Exit codes

| Code | When                                                                                                                                                                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | It answered. When watching: the net was sent, now or before, or cancelled, or with `--once` it would work                                                                                                                 |
| 1    | Something is wrong with what was asked, or the network did not answer. When watching: the net expired, with `--once` it would not work now, or the last alert did not arrive. When following with `--once`: health is low |

So a schedule that runs it with `--once` fails when the net expired or would not work now. One that was already sent or
cancelled gives 0, though it protects nothing any more. The text says which.

The code is in [`packages/cli`](https://github.com/akkuea/akkuea-safer/blob/main/packages/cli/README.md).
