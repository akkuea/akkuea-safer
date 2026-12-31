---
title: 'Who watches a safety net'
sidebarTitle: 'Watching'
description: 'Three ways to have somebody look after a safety net: a page, a command or a schedule on GitHub, with how often to look, which limit leaves enough room, and how to get an alert on your phone.'
---

A safety net does nothing until somebody sends it. Safer runs no service that watches, because that would
need a list of who owes what. So there are three ways, and you can use all of them at once: the first one
to send it wins, and it pays once.

| Way                    | Looks                      | Good for                                           |
| ---------------------- | -------------------------- | -------------------------------------------------- |
| Its page, left open    | Every 15 seconds           | Trying it, or an evening at your computer          |
| The command            | Every 15 seconds, or yours | A computer that stays on, yours or of a friend     |
| A schedule of your own | Every 5 to 30 minutes      | Nights and weekends, with nothing of yours running |

Whoever watches needs no key and gets no power. All that they hold is one repayment of your own debt, and
you can [cancel it](./risks.md#the-safety-net-layer-3-testnet-only) at any time.

## How often, and below which limit

The less often somebody looks, the more room the limit has to leave. We tried it with [a year of real
prices](./backtest.md) and 333 made-up loans, each with a health of 1.30 and a safety net that repays a quarter of the
debt. Without one, 82 of them could have been liquidated. With one, these still could:

| Somebody looks | Limit of 1.10 | Limit of 1.05 |
| -------------- | ------------- | ------------- |
| All the time   | 0             | 1             |
| Every 6 hours  | 0             | 5 to 9        |
| Every 12 hours | 0 to 2        | 13 to 26      |
| Once a day     | 0 to 10       | 20 to 40      |

So with a limit of 1.10 a schedule that looks a few times a day did nearly as well as a computer that never sleeps,
that year. With 1.05 it did not.

## The command

On the page of the safety net, press **Copy the command**, and run it in a copy of this repository:

```bash
bun safer watch safer-net-1.1_10.AAAA…              # until it is sent or expires
bun safer watch safer-net-1.1_10.AAAA… --once       # one look, for cron to repeat
```

Somebody who installed [the package](https://github.com/akkuea/akkuea-safer/blob/main/packages/sdk/README.md) has the same command, with Node.js and without this
repository: `npx @akkuea/safer watch`.

## Follow a loan, on mainnet too

A loan without a safety net can be watched as well. This signs nothing and pays nothing: it reads the loan every minute,
and tells you when health is low, what would end the loan and what would fix it.

```bash
export SAFER_ALERTS=https://ntfy.sh/a-long-name-that-nobody-can-guess
bun safer follow xoxno 8 --network mainnet --warn 1.3
bun safer follow blend G… --network mainnet
```

You hear when health is below what you say with `--warn`, 1.25 without it, and again for each twentieth that it falls
further. Repaying is up to you, in the app of the protocol. In [a schedule](#a-schedule-on-github), add `--once`: the look fails when health
is low, so GitHub writes to you even without an address for alerts.

## Alerts

The command can write to you, so that you hear about your loan while you are away from it. When it watches a safety net,
that is:

- when it begins, so that you know today whether the messages arrive
- when health is less than a twentieth above the limit, or below what you say with `--warn`
- when the net pays, with the transaction. From then on the loan has no net
- when the net would not pay: the wallet holds too little, it expired, or the protocol would refuse it
- when ten looks in a row have failed

It repeats the same thing only after six hours. An alert never holds back a payment: the payment goes first.

Say where in a variable of the environment called `SAFER_ALERTS`:

| Where    | What `SAFER_ALERTS` looks like                                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| ntfy     | `https://ntfy.sh/` and a long name that nobody can guess. Subscribe to it in [their app](https://ntfy.sh), without an account                   |
| Telegram | `https://api.telegram.org/bot…/sendMessage?chat_id=…`, with the token of [a bot of yours](https://core.telegram.org/bots#how-do-i-create-a-bot) |
| Discord  | The address of [a webhook](https://docs.discord.com/developers/resources/webhook) of your channel                                               |
| Slack    | The address of [a webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks) of your channel                           |

```bash
export SAFER_ALERTS=https://ntfy.sh/a-long-name-that-nobody-can-guess
bun safer watch safer-net-1.1_10.AAAA… --warn 1.25
```

We tried ntfy, [on testnet](./verification.md#the-alerts). The other three follow what each service documents, and nobody has tried them yet. Any other
address that starts with `https://` gets the message as plain text. **That address is a secret:** whoever knows it
can write to you, and with ntfy also read what you get. So it is no option of the command, because other
programs can see those, and no message or error repeats it. A message says the health of the loan, and which account of
XOXNO it is. The service that carries it can read that too.

The version 0.1.2 on npm does not have alerts yet. A copy of this repository does.

## A schedule on GitHub

This workflow belongs in a repository **of yours**, private, with the text of the safety net in a secret
called `SAFETY_NET`. It looks every half hour, because a free account has 2,000 minutes a month for private
repositories and each look takes one of them. In a public repository minutes are free, so it can look every
five: the secret stays secret, and anybody can read the health of the loan in the log. GitHub also runs
schedules late when it is busy. So leave more room between your limit and liquidation than you would with
the command.

```yaml
name: watch my loan
on:
  schedule:
    - cron: '*/30 * * * *'
permissions: {}
jobs:
  look:
    runs-on: ubuntu-latest
    timeout-minutes: 4
    steps:
      - uses: actions/checkout@v7
        with:
          repository: akkuea/akkuea-safer
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - run: bun safer watch "$SAFETY_NET" --once
        env:
          SAFETY_NET: ${{ secrets.SAFETY_NET }}
          SAFER_ALERTS: ${{ secrets.SAFER_ALERTS }} # only if you want alerts
```

A look fails when the net would not work: it expired, the wallet does not hold the money, or the protocol
would refuse it. GitHub then sends you an email, unless you turned those off. Once the net is sent, every
look says so, and you can turn the schedule off. With [alerts](#alerts), a look also fails when its message did not
arrive. Each look starts from nothing, so while health is close to the limit you hear it every time.
