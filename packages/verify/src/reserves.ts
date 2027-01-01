#!/usr/bin/env bun
import { contract, scValToNative } from '@stellar/stellar-sdk';
import { encode, networks, rpcTransport, snapshot } from '@akkuea/safer-soroban';
import { readBlendPool } from '@akkuea/safer-blend';
import { controllers } from '@akkuea/safer-xoxno';
import { pools } from '@akkuea/safer-blend';
const show = (v: unknown) =>
  JSON.stringify(v, (_k, x: unknown) => (typeof x === 'bigint' ? x.toString() : x));
for (const name of ['mainnet'] as const) {
  const { passphrase, servers } = networks[name];
  const t = rpcTransport({
    url: servers[0].url,
    networkPassphrase: passphrase,
    limits: servers[0].limits,
  });
  const client = await contract.Client.from({
    contractId: controllers[name],
    networkPassphrase: passphrase,
    rpcUrl: servers[0].url,
  });
  for (const f of client.spec.funcs())
    if (/get|view|has/.test(String(f.name)))
      console.log(`      F ${String(f.name)}(${f.inputs.map((i) => String(i.name)).join(', ')})`);
  for (let s = 1; s <= 12; s++) {
    await snapshot(t, (view) =>
      view(
        { contract: controllers[name], method: 'get_spoke', args: [encode.u32(s)] },
        (v) => scValToNative(v) as unknown,
      ),
    ).then(
      ({ value }) => {
        console.log(`      SPOKE ${s} ${show(value)}`);
      },
      (e: unknown) => {
        console.log(`      SPOKE ${s} ${String(e).slice(0, 80)}`);
      },
    );
  }
  const { value } = await snapshot(t, async (view) => {
    const p = await readBlendPool(view, pools[name][0]);
    return Promise.all(
      p.assets.map((a) =>
        view(
          { contract: p.pool, method: 'get_reserve', args: [encode.address(a)] },
          (v) => scValToNative(v) as { config: unknown },
        ),
      ),
    );
  });
  for (const r of value) console.log(`      BLEND ${show(r.config)}`);
}
