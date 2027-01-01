#!/usr/bin/env bun
/**
 * A loan that repays with its own collateral, without money in the wallet, on testnet. First the way that Safer does
 * not offer, which sells collateral in an exchange: now, and signed in advance. Then the one that it does, with
 * collateral of the asset that the loan owes.
 *
 *   bun run verify:collateral                 in a minute or two
 *   bun run verify:collateral --liquidation   once Blend has begun to liquidate it, in five or more
 */
import { createNets, createSafer, formatWad, parseWad, riskOf } from '@akkuea/safer';
import { createPractice, practiceWallet } from '@akkuea/safer/practice';
import { createTestnet, type LoanId } from '@akkuea/safer-actions';
import { rescale } from '@akkuea/safer-core';
import { anyLedger, decode, encode, networks, type ContractCall } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';
import { xdr } from '@stellar/stellar-sdk';
import { createStranger } from './ahead.ts';
import { rescueFromAuction } from './auction.ts';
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
    return { found, owed, held, health: riskOf(found).health ?? 0n };
  };
  const send = async (call: ContractCall): Promise<string> => {
    const { xdr: unsigned } = await testnet.prepare(address, call);
    const options = { address, networkPassphrase: networks.testnet.passphrase };
    const { signedTxXdr } = await wallet.signTransaction(unsigned, options);
    return (await testnet.submit(signedTxXdr)).hash;
  };
  /** Its owner signs it, and a stranger sends it. Then the stranger tries once more. */
  const sendAhead = async (call: ContractCall): Promise<void> => {
    const { signed, payments } = await stranger.sign(wallet, call);
    const before = await read();
    const hash = await stranger.send(call, signed);
    const after = await read();
    console.log(`      Health: ${formatWad(before.health, 4)}, ${formatWad(after.health, 4)}`);
    console.log(`      It takes ${payments} payments from the wallet. Sent by a stranger: ${hash}`);
    console.log(`      A second time: ${await stranger.send(call, signed).catch(reasonOf)}`);
  };
  return {
    loan,
    wallet,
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
 * What Safer offers: a loan that holds some of what it owes signs a net that pays with that. The wallet is left
 * empty, the loan falls, and somebody else sends it.
 */
async function withReserve(protocol: LoanId['protocol']): Promise<void> {
  const { loan, wallet, address, read, giveBack } = await open(protocol);
  const nets = createNets();
  const limit = parseWad('1.2');
  try {
    const { owed, found } = await read();
    const balance = () =>
      anyLedger(testnet.reads)(
        { contract: owed.asset, method: 'balance', args: [encode.address(address)] },
        decode.i128,
      );
    const all = rescale(await balance(), 7, 18, 'down');
    const { market } = owed;
    const added = await nets.reserve(wallet, { loan: found, market, amount: all });
    console.log(`PASS  A loan on ${protocol} holds what it owes as collateral: ${added}`);
    console.log(`      The wallet has ${await balance()} of it left`);

    const wish = { loan: found, market, amount: all / 3n, limit, from: 'loan' } as const;
    const net = await nets.sign(wallet, wish);
    console.log(`PASS  It signed a net that pays with that: ${(await nets.look(net)).state}`);
    const fell = await practice.fall(wallet, loan);
    const look = await nets.look(net);
    if (look.state !== 'sent') throw new Error(`it is ${look.state}`);
    const { health, after } = look;
    if (after === null || after <= health) throw new Error('health did not rise');
    const rise = `${formatWad(health, 4)}, ${formatWad(after, 4)}`;
    console.log(`PASS  It fell, ${fell}`);
    console.log(`      and a stranger sent the net: ${look.hash}`);
    console.log(`      Health: ${rise}. Once more: ${(await nets.look(net)).state}`);
  } finally {
    await giveBack();
  }
}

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

/** On Blend, the other half of the same net calls off a liquidation that has begun. */
async function inLiquidation(): Promise<void> {
  const { auction, rescue, before, after } = await rescueFromAuction(createTestnet(), {
    from: 'loan',
  });
  console.log(`PASS  Blend began a liquidation: ${auction}`);
  console.log(`      and the loan paid by itself and called it off: ${rescue}`);
  const ended = after === null ? 'nothing is owed' : formatWad(after, 4);
  console.log(`      Health: ${formatWad(before, 4)}, ${ended}`);
}

const attempts: readonly (readonly [string, () => Promise<void>])[] = process.argv.includes(
  '--liquidation',
)
  ? [['a liquidation on Blend', inLiquidation]]
  : [
      ['an exchange on XOXNO', throughExchange],
      ['the collateral of a loan on XOXNO', () => withReserve('xoxno')],
      ['the collateral of a loan on Blend', () => withReserve('blend')],
    ];
for (const [name, attempt] of attempts) {
  await attempt().catch((error: unknown) => {
    console.error(`FAIL  ${name}: ${reasonOf(error)}`);
    process.exitCode = 1;
  });
}
