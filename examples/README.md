# Examples

Two programs of somebody who only has the package, and nothing else of this repository.

- [`bot`](bot): Node.js. `alert.ts` says when a loan on mainnet gets close, and what to repay. `rescue.ts` does all
  of a safety net on testnet.
- [`page`](page): a browser. What a wallet or a lending page would add to its own.

They use `@akkuea/safer` from npm. From the root of the repository, this packs the code that is here instead, installs
that file in a new folder outside, and runs them there:

```bash
bun run try                # types, then the alert on mainnet and a rescue on testnet
bun run try --offline      # only the installation and the types
bun run try --page         # the page too, in Chrome
```
