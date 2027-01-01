#!/usr/bin/env bun
/**
 * Which markets of mainnet let the same asset be collateral and debt, so that a loan can hold a reserve of what it
 * owes. Reads settings of the protocols, and names no account.
 *
 *   bun run verify:reserves
 */
import { pools, readBlendPool } from '@akkuea/safer-blend';
import { decode, encode, connect, networks, snapshot, type View } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';
import { scValToNative } from '@stellar/stellar-sdk';
import { findXoxnoAccounts } from './discover.ts';

const controller = controllers.mainnet;
const transport = connect(networks.mainnet);
const nameOf = (view: View, asset: string) =>
  view({ contract: asset, method: 'symbol' }, decode.string);

const found = await findXoxnoAccounts(transport, controller);
const markets = [
  ...new Set(
    found.flatMap(({ account: { position } }) =>
      [...position.collateral, ...position.debt].map(({ market }) => market),
    ),
  ),
].sort();
for (const market of markets) {
  const [, hub = '', asset = ''] = /^hub(\d+):(.+)$/.exec(market) ?? [];
  const key = encode.struct({ hub_id: encode.u32(Number(hub)), asset: encode.address(asset) });
  for (let spoke = 1; spoke <= 10; spoke++) {
    const args = [encode.u32(spoke), key];
    const { value } = await snapshot(transport, async (view) => {
      const settings = await view(
        { contract: controller, method: 'get_spoke_asset', args },
        (read) =>
          JSON.stringify(scValToNative(read), (_, x: unknown) =>
            typeof x === 'bigint' ? String(x) : x,
          ),
      ).catch(() => null);
      return settings && [await nameOf(view, asset), settings];
    });
    if (value) console.log(`      X hub ${hub}, group ${spoke}: ${value.join(' ')}`);
  }
}
const { value } = await snapshot(transport, async (view) => {
  const { pool, assets } = await readBlendPool(view, pools.mainnet[0]);
  const read = decode.struct({
    config: decode.struct({ c_factor: decode.u32, l_factor: decode.u32, enabled: decode.bool }),
  });
  return Promise.all(
    assets.map(async (asset) => ({
      name: await nameOf(view, asset),
      ...(
        await view({ contract: pool, method: 'get_reserve', args: [encode.address(asset)] }, read)
      ).config,
    })),
  );
});
for (const { name, c_factor, l_factor, enabled } of value)
  console.log(`      B ${name} ${c_factor} ${l_factor} ${String(enabled)}`);
