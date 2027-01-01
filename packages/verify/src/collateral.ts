#!/usr/bin/env bun
/**
 * Can a loan be repaid with its own collateral, without money in the wallet? Two ways, on testnet, with the
 * protocols' own calls. An experiment: nothing else in Safer uses it.
 *
 *   bun run verify:collateral
 */
import { createSafer, formatWad, riskOf } from '@akkuea/safer';
import { createPractice, practiceWallet } from '@akkuea/safer/practice';
import { BLEND_REQUEST, blendCall, createTestnet, type LoanId } from '@akkuea/safer-actions';
import { encode, networks, type ContractCall } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';
import { xdr } from '@stellar/stellar-sdk';
import { poolsFor, routeThrough } from './route.ts';

const TOKEN = 10n ** 7n;
const NOTHING = xdr.ScVal.scvBytes(new Uint8Array());
const practice = createPractice();
const testnet = createTestnet();

/** A practice loan, and what its owner can do with it. */
async function open(protocol: LoanId['protocol']) {
  const wallet = practiceWallet();
  const loan = await practice.open(wallet, protocol);
  const { address } = wallet;
  const read = async () => {
    const { loans } = await createSafer({ network: 'testnet' }).loansOf(address);
    const [found] = loans;
    if (found?.status !== 'valued') throw new Error('there is no loan');
    const [owed] = found.position.debt;
    const held = found.position.collateral.find(({ market }) => market !== owed?.market);
    if (!owed || !held) throw new Error('it holds or owes nothing');
    return { owed, held, health: riskOf(found).health ?? 0n };
  };
  const send = async (call: ContractCall): Promise<string> => {
    const { xdr: unsigned } = await testnet.prepare(address, call);
    const options = { address, networkPassphrase: networks.testnet.passphrase };
    const { signedTxXdr } = await wallet.signTransaction(unsigned, options);
    return (await testnet.submit(signedTxXdr)).hash;
  };
  return { loan, address, read, send, giveBack: () => practice.giveBack(wallet, loan) };
}

const reasonOf = (error: unknown): string =>
  ((error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '').slice(0, 200);

const part = (market: string) => {
  const [, hub = '', asset = ''] = /^hub(\d+):(C\w+)$/.exec(market) ?? [];
  const key = encode.struct({ hub_id: encode.u32(Number(hub)), asset: encode.address(asset) });
  return { asset, key };
};

async function onXoxno(): Promise<void> {
  const { loan, address, read, send, giveBack } = await open('xoxno');
  if (loan.protocol !== 'xoxno') throw new Error('it is not on XOXNO');
  const account = encode.u64(BigInt(loan.account));
  const person = encode.address(address);
  const repay = (from: xdr.ScVal, units: bigint, to: xdr.ScVal, swap: xdr.ScVal): ContractCall => ({
    contract: controllers.testnet,
    method: 'repay_debt_with_collateral',
    args: [person, account, from, encode.i128(units), to, swap, xdr.ScVal.scvBool(false)],
  });
  try {
    const first = await read();
    const [from, to] = [part(first.held.market), part(first.owed.market)];

    // 1. Sell collateral in an exchange, and repay with what comes out.
    const pools = await poolsFor(from.asset, to.asset);
    console.log(`Pools between them: ${pools.map(({ dex }) => dex).join(', ') || 'none'}`);
    for (const pool of pools) {
      const route = (least: bigint) => routeThrough(pool, from.asset, to.asset, least) ?? NOTHING;
      try {
        const hash = await send(repay(from.key, 20n * TOKEN, to.key, route(1n)));
        const then = await read();
        const sold = first.held.value - then.held.value;
        const repaid = first.owed.value - then.owed.value;
        console.log(`PASS  Sold $${formatWad(sold, 2)}, repaid $${formatWad(repaid, 2)}: ${hash}`);
        console.log(`      Health: ${formatWad(first.health, 4)}, ${formatWad(then.health, 4)}`);
        const greedy = repay(from.key, 20n * TOKEN, to.key, route(10n ** 15n));
        console.log(`      With too high a floor: ${await send(greedy).catch(reasonOf)}`);
        break;
      } catch (error) {
        console.log(`      ${pool.dex} ${pool.id}: ${reasonOf(error)}`);
      }
    }

    // 2. A reserve inside the loan, of what is owed. It repays without an exchange.
    const reserve = 10n * TOKEN;
    const amounts = encode.vec([encode.vec([to.key, encode.i128(reserve)])]);
    await send({
      contract: controllers.testnet,
      method: 'supply',
      args: [person, account, encode.u32(0), amounts],
    });
    const kept = await read();
    const hash = await send(repay(to.key, reserve - 1n, to.key, NOTHING));
    const then = await read();
    console.log(`PASS  A reserve repaid on XOXNO, without an exchange: ${hash}`);
    console.log(`      Health: ${formatWad(kept.health, 4)}, ${formatWad(then.health, 4)}`);
  } finally {
    await giveBack();
  }
}

async function onBlend(): Promise<void> {
  const { loan, address, read, send, giveBack } = await open('blend');
  if (loan.protocol !== 'blend') throw new Error('it is not on Blend');
  try {
    const { asset } = (await read()).owed;
    const reserve = 10n * TOKEN;
    const put = { type: BLEND_REQUEST.add, asset, units: reserve };
    await send(blendCall(loan.pool, address, [put]));
    const kept = await read();
    // Both in one call, so that the pool moves only the difference.
    const units = reserve - 1n;
    const both = [
      { type: BLEND_REQUEST.repay, asset, units },
      { type: BLEND_REQUEST.take, asset, units },
    ];
    const hash = await send(blendCall(loan.pool, address, both));
    const then = await read();
    console.log(`PASS  A reserve repaid on Blend, without an exchange: ${hash}`);
    console.log(`      Health: ${formatWad(kept.health, 4)}, ${formatWad(then.health, 4)}`);
  } finally {
    await giveBack();
  }
}

for (const attempt of [onXoxno, onBlend]) {
  await attempt().catch((error: unknown) => {
    console.error(`FAIL  ${attempt.name}: ${reasonOf(error)}`);
    process.exitCode = 1;
  });
}
