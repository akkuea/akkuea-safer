# Who watches a safety net

A safety net does nothing until somebody sends it. Safer runs no service that watches, because that would
need a list of who owes what. So there are three ways, and you can use all of them at once: the first one
to send it wins, and it pays once.

| Way                    | Looks                      | Good for                                           |
| ---------------------- | -------------------------- | -------------------------------------------------- |
| Its page, left open    | Every 15 seconds           | Trying it, or an evening at your computer          |
| The command            | Every 15 seconds, or yours | A computer that stays on, yours or of a friend     |
| A schedule of your own | Every 5 to 30 minutes      | Nights and weekends, with nothing of yours running |

Whoever watches needs no key and gets no power. All that they hold is one repayment of your own debt, and
you can [cancel it](risks.md#the-safety-net-layer-3-testnet-only) at any time.

## The command

On the page of the safety net, press **Copy the command**, and run it in a copy of this repository:

```bash
bun safer watch safer-net-1.1_10.AAAA…              # until it is sent or expires
bun safer watch safer-net-1.1_10.AAAA… --once       # one look, for cron to repeat
```

Somebody who installed [the package](../packages/sdk/README.md) has the same command, with Node.js and without this
repository: `npx safer watch`.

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
```

A look fails when the net would not work: it expired, the wallet does not hold the money, or the protocol
would refuse it. GitHub then sends you an email, unless you turned those off. Once the net is sent, every
look says so, and you can turn the schedule off.
