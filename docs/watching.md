# Who watches a safety net

A safety net does nothing until somebody sends it. Safer runs no service that watches, because that would
need a list of who owes what. So there are three ways, and you can use all of them at once: the first one
to send it wins, and it pays once.

| Way                    | Looks                      | Good for                                           |
| ---------------------- | -------------------------- | -------------------------------------------------- |
| Its page, left open    | Every 15 seconds           | Trying it, or an evening at your computer          |
| The command            | Every 15 seconds, or yours | A computer that stays on, yours or of a friend     |
| A schedule of your own | Every 5 minutes at best    | Nights and weekends, with nothing of yours running |

Whoever watches needs no key and gets no power. All that they hold is one repayment of your own debt, and
you can [cancel it](risks.md#the-safety-net-layer-3-testnet-only) at any time.

## The command

On the page of the safety net, press **Copy the command**, and run it in a copy of this repository:

```bash
bun safer watch safer-net-1.1_10.AAAA…              # until it is sent or expires
bun safer watch safer-net-1.1_10.AAAA… --once       # one look, for cron to repeat
```

## A schedule on GitHub

This workflow belongs in a repository **of yours**, private, with the text of the safety net in a secret
called `SAFETY_NET`. It looks every five minutes. GitHub runs schedules late when it is busy, sometimes by
many minutes, so leave more room between your limit and liquidation than you would with the command.

```yaml
name: watch my loan
on:
  schedule:
    - cron: '*/5 * * * *'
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

It writes the health of the loan in its log, which only you can see in a private repository. Once the net
is sent, it says so on every run, and you can turn it off.
