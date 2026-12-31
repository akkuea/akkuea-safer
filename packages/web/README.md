# @akkuea/safer-web

Shows how far a loan is from liquidation, what would move it, what a liquidation would cost, and what a
repayment or a deposit would change. On testnet it also opens a practice loan, pays, and signs a
[safety net](../actions/README.md#the-safety-net). On mainnet it only reads. In English and Spanish.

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
- **An old price takes away a good answer.** When the price to watch is more than an hour old, the
  page says that it cannot tell how much room there is.
- **It warns about what moves.** With USDC as collateral and XLM as debt, the danger is that XLM rises,
  even when USDC is a little nearer to its own limit. So what follows the dollar or the euro counts as
  four times farther away, and its price can be a day old, because oracles leave it alone for hours.
  `steady.ts` lists those assets. One that leaves its usual price counts as any other again.
- **It says when it does not know.** A protocol without a price, a network that does not answer and
  numbers that are minutes old each have their own page or notice.
- **Text is in two files**, `messages.en.ts` and `messages.es.ts`. The compiler refuses a language that
  misses a sentence.

## The site and the app

The first page and the method explain Safer. Everything else is the app, in a frame of its own (`views/shell.ts`), with a
menu that has only what makes sense at that moment. [Every page, with its address](../../docs/web-app.md#the-pages).

There are two ways to see a safety net work on testnet, and both end by giving the test money back:

- **One click**, in `demo.ts`. It opens a loan, signs its net, tries to steal with it, brings the loan down and lets the
  net pay. The tower on that page is the real loan. When one protocol cannot lend at that moment, it goes on with the other.
- **Step by step**, from **Practice**. `guide` in `views/practice.ts` says which of the five steps comes next.

## The tower

The first page is a loan as a tower. Every layer is a 5% change in the price that matters most, and the
sea is where liquidation starts. Whoever pastes an address gets their own.

| File               | What it does                                                                       |
| ------------------ | ---------------------------------------------------------------------------------- |
| `fall.ts`          | What to build from a loan, and what a net pays, with the arithmetic of the actions |
| `tower.ts`         | Builds it, pulls layers out, and catches it with the net                           |
| `physics.ts`       | Blocks that fall, push each other and come to rest                                 |
| `tower-paint.ts`   | Draws it on a canvas                                                               |
| `tower-element.ts` | Joins them in `<safer-tower>`, with the handle, the keyboard and the clock         |
| `sound.ts`         | Makes every sound when it is needed. Off until somebody turns it on                |

- **Prices are still whole numbers.** Only heights and pixels are floating point, and no price is ever
  read back from the picture.
- **It only pretends.** Moving the price or putting the net signs nothing, and the page says so.
- **Not every loan has a tower.** When no single price can start a liquidation, the address opens on the
  list of loans.
- **It is not only a picture.** The handle works with the arrow keys, and what the tower shows is also
  written. Who prefers less motion sees the result without the fall.

## Signing, on testnet only

- **The key stays in the browser.** Without a wallet, the browser makes an Ed25519 key that not even the
  page can take out, and keeps it for the next visit. With [Varial](https://varialwallet.com) (formerly
  Freighter), every signature is approved there.
- **The server prepares and sends, and never signs for anyone.** `src/server/desk.ts` answers a question
  such as "what do I sign to repay this?" with the call and its hash. The browser signs that hash.
- **The page of a safety net is its own address**, `#/net/…`, so it can be left with somebody. Browsers do
  not send what follows the `#` to a server. While the page is open it looks at the loan every 15 seconds.

We tried the key of the browser on testnet, in a real Chrome. The messages for Varial follow the source of
its extension and are tested against a stand-in, not against the extension itself.

## Settings

All of them are optional.

| Variable               | What it does                                                           | Without it                          |
| ---------------------- | ---------------------------------------------------------------------- | ----------------------------------- |
| `SAFER_NETWORK`        | `mainnet` or `testnet`                                                 | `mainnet`                           |
| `SAFER_RPC_URL`        | A Stellar RPC server to ask first                                      | [Public ones](../../docs/rpc.md)    |
| `SAFER_RPC_PER_SECOND` | The most requests to send the first server every second                | 10 for yours, 20 for the public one |
| `SAFER_RPC_BACKUPS`    | `public` asks the public servers when yours fails, and `none` does not | `public`                            |
| `PORT`, `HOST`         | Where to listen                                                        | 3000, only this computer            |

The address of an RPC server can hold a key. Only our server sees it, and it never writes it to a log.

## How long it takes

Every value of a loan has to come from one ledger, which lasts about five seconds, so the public servers
set the pace. On mainnet, on December 29, 2026:

| Looked up                             | Took     |
| ------------------------------------- | -------- |
| One loan                              | 1 to 2 s |
| An address with ten accounts on XOXNO | 7 s      |

It reads the first ten accounts of an address and says how many it left out.

## Look at it

```bash
bun run screens
```

Opens every page in Chrome, on two phones, a laptop and a desktop, in light and dark, with loans that are recorded
or invented. It fails when something does not fit, cannot be read or cannot be pressed, and leaves a
picture of every page in `screens/`. It needs Chrome installed. On GitHub it only runs by hand: Actions,
screens, Run workflow.

```bash
bun run screens:live
```

Does the whole path in a real browser on the real testnet: it opens a loan on XOXNO and another on Blend,
signs a safety net for each, makes health fall, and prints the transactions that repaid them.

```bash
bun run film
```

Takes the pictures of our video, at double size, from a real rescue on testnet.

`bun run verify:web --network mainnet` asks it about addresses that really hold loans, and says how
many it found and how long that took.

## On Vercel

`vercel.json` holds all that a project on Vercel needs, with the root of the repository as its root
directory. Vercel serves the pages as files, and one function, in Node.js, answers questions. It has 60
seconds, and the app gives up after 45.

```bash
bun run build:vercel      # writes .vercel/output, as Vercel does
bun run preview:vercel    # then open http://localhost:3000
```

The first time, in this order:

1. To keep it closed at first, make **All Deployments** the default of Deployment Protection in the team's settings. Otherwise its address is open to everybody from the first deployment.
2. Import the repository. The Vercel app for GitHub needs access to it, and whoever writes the commits
   has to be in the team, with GitHub connected to their account.
3. Nothing else is needed to read the network. With an RPC server of our own, set `SAFER_RPC_URL`, marked
   as sensitive, and `SAFER_RPC_PER_SECOND`, below what the server allows. The limit is for one instance,
   and Vercel starts more when many people come at once.
4. In the project's firewall, limit how often one IP address can ask `/api/loans`, `/api/testnet/loans` and `/api/act`.

After that, every push to `main` goes out by itself.

A lookup takes 10 to 25 requests to the RPC server, and up to 110 for an address with ten accounts.

## Online

It is at [safer.acachete.xyz](https://safer.acachete.xyz), and [its documentation](https://akkuea.mintlify.site/web-app) explains every page. What is done, and what is still missing:

- [x] RPC servers that take the visitors of a launch. [Four public ones](../../docs/rpc.md), one behind
      the other. A server with a key can go in front of them if many people come.
- [x] A domain.
- [ ] Terms and a privacy notice, reviewed by a lawyer. The notice has to name whoever hosts the app and
      whoever runs the RPC servers, because all of them take part in a lookup.
- [ ] A way to know that it is failing, without keeping the addresses that people look up.
- [ ] Permission to use the names of XOXNO and Blend the way the pages do.
