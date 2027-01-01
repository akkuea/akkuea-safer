#!/usr/bin/env bun
/**
 * Are the interest rates right? Reads what each market of mainnet charges and pays, waits, and compares it with what
 * the contracts really added in between. Names no account.
 *
 *   bun run verify:interest
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { pools, readBlendPool, readBlendRates } from '@akkuea/safer-blend';
import { formatWad, WAD } from '@akkuea/safer-core';
import { connect, decode, encode, networks, snapshot, type View } from '@akkuea/safer-soroban';
import { controllers, readXoxnoMarkets, readXoxnoRates, vaults } from '@akkuea/safer-xoxno';

const WAIT = 60_000;
const YEAR = 31_557_600n;
/** A rate below this adds too little in a minute to measure. */
const SMALL = WAD / 1000n;

const transport = connect(networks.mainnet);
const [address] = pools.mainnet;
const pool = await snapshot(transport, (view) => readBlendPool(view, address)).then(
  (seen) => seen.value,
);
const nameOf = (view: View, asset: string) =>
  view({ contract: asset, method: 'symbol' }, decode.string);

const indexes = decode.struct({
  data: decode.struct({ b_rate: decode.i128, d_rate: decode.i128 }),
});
/** The assets that Blend has are the ones that XOXNO lends in its first hub too. */
const key = (asset: string) => ({ hub_id: 1, asset });

/** What a share of each market is worth at one moment, and what it says that a year adds. */
const look = () =>
  snapshot(transport, async (view) => {
    const blend = pool.assets.map(async (asset) => {
      const args = [encode.address(asset)];
      const [{ data }, rates, name] = await Promise.all([
        view({ contract: address, method: 'get_reserve', args }, indexes),
        readBlendRates(view, pool, asset),
        nameOf(view, asset),
      ]);
      return { name: `Blend ${name}`, rates, collateral: data.b_rate, debt: data.d_rate };
    });
    const xoxno = pool.assets.map(async (asset) => {
      const [markets, rates, name] = await Promise.all([
        readXoxnoMarkets(view, controllers.mainnet, [key(asset)]),
        readXoxnoRates(view, vaults.mainnet, key(asset)),
        nameOf(view, asset),
      ]);
      const [market] = markets.values();
      if (!market) throw new Error(`XOXNO has no ${name}`);
      const { supply_index: collateral, borrow_index: debt } = market;
      return { name: `XOXNO ${name}`, rates, collateral, debt };
    });
    // One that XOXNO does not have says nothing about the others.
    const seen = await Promise.allSettled([...blend, ...xoxno]);
    return seen.flatMap((one) => (one.status === 'fulfilled' ? [one.value] : []));
  });

const before = await look();
await sleep(WAIT);
const after = await look();
const seconds = BigInt(after.ledger.closedAt - before.ledger.closedAt);
const share = (value: bigint) => `${formatWad(value * 100n, 3)}%`;

let compared = 0;
let wrong = 0;
for (const now of after.value) {
  const then = before.value.find(({ name }) => name === now.name);
  if (!then) continue;
  for (const side of ['collateral', 'debt'] as const) {
    const real = ((now[side] - then[side]) * WAD * YEAR) / (then[side] * seconds);
    const said = now.rates[side];
    const apart = real > said ? real - said : said - real;
    // Somebody can borrow or repay in between, which moves the rate a little.
    const right = apart <= said / 50n + SMALL / 10n;
    if (said >= SMALL) compared++;
    if (!right) wrong++;
    console.log(
      `${right ? 'PASS' : 'FAIL'}  ${now.name}, ${side}: it says ${share(said)} a year, and added ${share(real)}`,
    );
  }
}
if (wrong > 0 || compared < 4) throw new Error(`${wrong} wrong of ${compared} worth comparing`);
