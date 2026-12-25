# @akkuea/safer-web

Shows how far a loan is from liquidation, what would move it, and what a repayment or a deposit would
change. Read-only: it connects to no wallet and signs nothing. In English and Spanish.

```bash
bun run web        # then open http://localhost:3000
```

## How it works

A small server reads the network and the browser draws the answer. [Why not read from the
browser](../../docs/decisions.md#6-our-server-reads-the-network-not-the-browser).

| Folder       | What is in it                                                                   |
| ------------ | ------------------------------------------------------------------------------- |
| `src/server` | Finds the loans of an address in both protocols, and serves the pages           |
| `src/shared` | What the server and the browser say to each other, with every digit of a number |
| `src/client` | The pages. `risk.ts` decides what to say, `views/` says it                      |
| `screens`    | Opens every page in a real browser                                              |

- **Nothing is rounded on the way.** Amounts travel as whole numbers and are only cut to be shown,
  always against the user: room down, repayments up.
- **An old price takes away a good answer.** When the price behind the nearest liquidation is more than
  an hour old, the page says that it cannot tell how much room there is.
- **It says when it does not know.** A protocol without a price, a network that does not answer and
  numbers that are minutes old each have their own page or notice.
- **Text is in two files**, `messages.en.ts` and `messages.es.ts`. The compiler refuses a language that
  misses a sentence.

## Settings

All of them are optional.

| Variable               | What it does                              | Without it                 |
| ---------------------- | ----------------------------------------- | -------------------------- |
| `SAFER_NETWORK`        | `mainnet` or `testnet`                    | `mainnet`                  |
| `SAFER_RPC_URL`        | The Stellar RPC server to ask             | A public one               |
| `SAFER_RPC_PER_SECOND` | The most requests to send it every second | What the public one allows |
| `PORT`, `HOST`         | Where to listen                           | 3000, only this computer   |

The address of an RPC server can hold a key. Only our server sees it.

## How long it takes

Every value of a loan has to come from one ledger, which lasts about five seconds, so the public server
sets the pace. On mainnet, on December 25, 2026:

| Looked up                              | Took                                                        |
| -------------------------------------- | ----------------------------------------------------------- |
| One loan                               | 3 to 6 s                                                    |
| An address with ten accounts on XOXNO  | 27 s                                                        |
| The same address, on a slower occasion | Over 45 s, so the page said that it could not reach Stellar |

It reads the first ten accounts of an address and says how many it left out.

## Look at it

```bash
bun run screens
```

Opens every page in Chrome, on a phone and on a desktop, in light and dark, with loans that are recorded
or invented. It fails when something does not fit, cannot be read or cannot be pressed, and leaves a
picture of every page in `screens/`. It needs Chrome installed. On GitHub it only runs by hand: Actions,
screens, Run workflow.

`bun run verify:web --network mainnet` asks it about addresses that really hold loans, and says how
many it found and how long that took.

## Before it goes online

It only runs on your own computer today. These come first:

- [ ] A place to run it, with HTTPS in front, and a domain.
- [ ] An RPC server of our own or a paid one. The public one allows a few requests a second, shared by
      every visitor, and it fails now and then.
- [ ] A limit for each visitor. Today there is only one for everybody.
- [ ] Terms and a privacy notice, reviewed by a lawyer.
- [ ] A way to know that it is failing, without keeping the addresses that people look up.
- [ ] Permission to use the names of XOXNO and Blend the way the pages do.
