---
title: 'The server'
description: 'How to run the server behind the web app, its settings, the five questions it answers over HTTP, its limits, and what it keeps about the people who ask.'
---

The web app is a set of files and a small server that reads Stellar for the browser.
[Why there is one](./decisions.md#6-our-server-reads-the-network-not-the-browser).

**To build on Safer, use [the package](./sdk.md) and not this server.** It has no promise of staying the same, and
exists for our own page.

## Run it

```bash
bun start                 # installs and serves http://localhost:3000
bun run web               # the same, without installing
bun run build:vercel      # the files and the function that Vercel serves
```

[How it goes to Vercel](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/README.md).

## Settings

All of them are optional, and are variables of the environment.

| Variable               | What it does                                                           | Without it                                     |
| ---------------------- | ---------------------------------------------------------------------- | ---------------------------------------------- |
| `SAFER_NETWORK`        | `mainnet` or `testnet`                                                 | `mainnet`                                      |
| `SAFER_RPC_URL`        | A Stellar RPC server to ask first                                      | [Public ones](./rpc.md)                        |
| `SAFER_RPC_PER_SECOND` | The most requests to send the first server every second                | 10 for yours, 20 for the public one of mainnet |
| `SAFER_RPC_BACKUPS`    | `public` asks the public servers when yours fails, and `none` does not | `public`                                       |
| `PORT`, `HOST`         | Where to listen                                                        | 3000, only this computer                       |

They are read in [`config.ts`](https://github.com/akkuea/akkuea-safer/blob/main/packages/web/src/server/config.ts).

## What it answers

Every question is a `POST`, so that nothing about anybody is in an address that servers log.

| Path                 | Body                                           | Answer                                               |
| -------------------- | ---------------------------------------------- | ---------------------------------------------------- |
| `/api/loans`         | An address or an account number, as plain text | Its loans, with every figure                         |
| `/api/check`         | JSON: a network, a loan and its owner          | What the contract says, next to our number           |
| `/api/rehearse`      | The same, with a payment                       | Whether the contract would take it. A simulation     |
| `/api/testnet/loans` | Like `/api/loans`                              | Loans on testnet                                     |
| `/api/act`           | JSON with what to do, in `do`                  | On testnet: what to sign, or what came of sending it |

```bash
curl --data 8 http://localhost:3000/api/loans
```

Whole numbers with 18 decimals travel as `{ "$wad": "1300000000000000000" }`, because JSON would lose digits. The shapes
are types in [`packages/web/src/shared`](https://github.com/akkuea/akkuea-safer/tree/main/packages/web/src/shared).

| Status | `error`       | When                                                        |
| ------ | ------------- | ----------------------------------------------------------- |
| 400    | `invalid`     | It is not a question that the page would ask                |
| 422    | `refused`     | The network or the protocol said no. `reason` has its words |
| 502    | `unreachable` | The network did not answer, or not in 45 seconds            |
| 503    | `busy`        | 20 questions are being answered already                     |

## Its limits

- It reads a loan for every ten requests a second that its first server takes, so two at a time on mainnet with the public ones, and one on testnet. People who
  ask the same within five seconds share one answer.
- It reads the first ten accounts of an address on XOXNO, and says how many it left out.
- Public servers set the pace. [What they take](./rpc.md).

## What it keeps

Nothing about who asked, or about what. There is no database, and the log has only the time, the kind of an error and which
Stellar server failed.
[The security model](./security.md#the-web-app).
