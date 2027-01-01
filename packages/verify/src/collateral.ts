#!/usr/bin/env bun
/**
 * Can a loan be repaid with its own collateral, without money in the wallet? Two ways, on testnet, with the
 * protocols' own calls: now, and signed in advance for a stranger to send. An experiment: nothing else in
 * Safer uses it.
 *
 *   bun run verify:collateral
 */
import { createSafer, formatWad, riskOf } from '@akkuea/safer';
import { createPractice, practiceWallet } from '@akkuea/safer/practice';
import {
  BLEND_REQUEST,
  blendCall,
  callFor,
  createTestnet,
  type LoanId,
} from '@akkuea/safer-actions';
import { anyLedger, decode, encode, networks, type ContractCall } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';
import { xdr } from '@stellar/stellar-sdk';
import { createStranger } from './ahead.ts';
import { poolsFor, routeThrough } from './route.ts';

const TOKEN = 10n ** 7n;
const NOTHING = xdr.ScVal.scvBytes(new Uint8Array());
const practice = createPractice();
const testnet = createTestnet();
const stranger = await createStranger(testnet);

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
  /** Its owner signs it, the loan falls, and a stranger sends it. Then the stranger tries once more. */
  const sendAhead = async (call: ContractCall, { falls = false } = {}): Promise<void> => {
    const { signed, payments } = await stranger.sign(wallet, call);
    if (falls) await practice.fall(wallet, loan);
    const before = await read();
    const hash = await stranger.send(call, signed);
    const after = await read();
    console.log(`      Health: ${formatWad(before.health, 4)}, ${formatWad(after.health, 4)}`);
    console.log(`      It takes ${payments} payments from the wallet. Sent by a stranger: ${hash}`);
    console.log(`      A second time: ${await stranger.send(call, signed).catch(reasonOf)}`);
  };
  return {
    loan,
    address,
    read,
    send,
    sendAhead,
    giveBack: () => practice.giveBack(wallet, loan),
  };
}

const reasonOf = (error: unknown): string =>
  ((error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '').slice(0, 200);

const part = (market: string) => {
  const [, hub = '', asset = ''] = /^hub(\d+):(C\w+)$/.exec(market) ?? [];
  const key = encode.struct({ hub_id: encode.u32(Number(hub)), asset: encode.address(asset) });
  return { asset, key };
};

/** Sells collateral in an exchange, and repays with what comes out. Only XOXNO has a call for that. */
async function throughExchange(): Promise<void> {
  const { loan, address, read, send, sendAhead, giveBack } = await open('xoxno');
  if (loan.protocol !== 'xoxno') throw new Error('it is not on XOXNO');
  const repay = (from: xdr.ScVal, units: bigint, to: xdr.ScVal, swap: xdr.ScVal) =>
    settle(loan.account, address, from, units, to, swap);
  try {
    const first = await read();
    const [from, to] = [part(first.held.market), part(first.owed.market)];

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
        const ahead = repay(from.key, 20n * TOKEN, to.key, route(1n));
        console.log('PASS  The same, signed in advance');
        await sendAhead(ahead);
        break;
      } catch (error) {
        console.log(`      ${pool.dex} ${pool.id}: ${reasonOf(error)}`);
      }
    }
  } finally {
    await giveBack();
  }
}

/**
 * Everything that the wallet holds of what it owes goes into the loan as collateral. Half of it repays there.
 */
async function withReserve(protocol: LoanId['protocol']): Promise<void> {
  const { loan, address, read, send, sendAhead, giveBack } = await open(protocol);
  const view = anyLedger(testnet.reads);
  try {
    const { owed } = await read();
    const balance = () =>
      view(
        { contract: owed.asset, method: 'balance', args: [encode.address(address)] },
        decode.i128,
      );
    const reserve = await balance();
    const { market } = owed;
    await send(await callFor(view, { kind: 'add', loan, owner: address, market, units: reserve }));
    const units = reserve / 2n;
    console.log(`PASS  A reserve inside a loan on ${protocol} repays, signed in advance`);
    console.log(`      The wallet holds ${await balance()} of it now`);
    await sendAhead(
      loan.protocol === 'xoxno'
        ? settle(loan.account, address, part(market).key, units, part(market).key, NOTHING)
        : netted(
            blendCall(loan.pool, address, [
              { type: BLEND_REQUEST.repay, asset: market, units },
              { type: BLEND_REQUEST.take, asset: market, units },
            ]),
          ),
      { falls: true },
    );
  } finally {
    await giveBack();
  }
}

/** Blend's other door, which moves only the difference between what comes in and what goes out. */
const netted = (call: ContractCall): ContractCall => ({ ...call, method: 'submit_with_allowance' });

/** XOXNO's own repayment from collateral, with the exchange that it goes through, if any. */
const settle = (
  account: string,
  owner: string,
  from: xdr.ScVal,
  units: bigint,
  to: xdr.ScVal,
  swap: xdr.ScVal,
): ContractCall => ({
  contract: controllers.testnet,
  method: 'repay_debt_with_collateral',
  args: [
    encode.address(owner),
    encode.u64(BigInt(account)),
    from,
    encode.i128(units),
    to,
    swap,
    xdr.ScVal.scvBool(false),
  ],
});

for (const [name, attempt] of [
  ['an exchange on XOXNO', throughExchange],
  ['a reserve on XOXNO', () => withReserve('xoxno')],
  ['a reserve on Blend', () => withReserve('blend')],
] as const) {
  await attempt().catch((error: unknown) => {
    console.error(`FAIL  ${name}: ${reasonOf(error)}`);
    process.exitCode = 1;
  });
}
