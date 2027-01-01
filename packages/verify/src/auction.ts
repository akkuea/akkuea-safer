import { setTimeout as sleep } from 'node:timers/promises';
import {
  BLEND_REQUEST,
  blendCall,
  DAY,
  lookAfter,
  readHealth,
  type Testnet,
} from '@akkuea/safer-actions';
import { limitOf, pools, readBlendPool, readBlendState } from '@akkuea/safer-blend';
import { parseWad, WAD } from '@akkuea/safer-core';
import {
  anyLedger,
  ContractError,
  decode,
  encode,
  snapshot,
  type ContractCall,
} from '@akkuea/safer-soroban';
import { createBorrower } from './borrower.ts';

const [POOL] = pools.testnet;
const LUMENS = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const DOLLARS = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
const DOLLARS_NAME = 'USDC:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56';
/** What the net repays: 30 XLM. */
const UNITS = 30n * 10n ** 7n;
/** How long to wait for interest to bring the loan below 1. It took about 200 seconds in December 2026. */
const PATIENCE = 10 * 60_000;

/** Interest was too low that day for the loan to fall. It says nothing about safety nets. */
export class SlowInterest extends Error {
  override readonly name = 'SlowInterest';
}

/** What a rescue from a liquidation left behind. */
export interface Rescue {
  readonly borrowed: string;
  readonly auction: string;
  readonly rescue: string;
  readonly before: bigint;
  readonly after: bigint | null;
  readonly waited: number;
}

/**
 * Lets a loan on Blend fall below 1 for real, opens a liquidation on it, and has its safety net call
 * that off. Nobody moves a price: the loan borrows the most that Blend lends, and XLM costs more in
 * interest there than dollars earn. With `from` set to `loan`, it also holds some XLM, and that is what pays.
 */
export async function rescueFromAuction(
  testnet: Testnet,
  { from = 'wallet' }: { readonly from?: 'wallet' | 'loan' } = {},
): Promise<Rescue> {
  const view = anyLedger(testnet.reads);
  const lender = createBorrower(testnet);
  const borrower = createBorrower(testnet);
  const { owner } = borrower;

  // Dollars of testnet are hard to come by, so somebody else borrows them first and hands them over.
  await Promise.all([
    lender.open('blend'),
    testnet.fund(owner).then(() => borrower.act({ trust: DOLLARS_NAME })),
  ]);
  const dollarsOf = (address: string) =>
    view({ contract: DOLLARS, method: 'balance', args: [encode.address(address)] }, decode.i128);
  const dollars = await dollarsOf(lender.owner);
  await lender.act(sendDollars(lender.owner, owner, dollars));

  const { add, borrow } = BLEND_REQUEST;
  await borrower.act(
    blendCall(POOL, owner, [
      { type: add, asset: DOLLARS, units: dollars },
      ...(from === 'loan' ? [{ type: add, asset: LUMENS, units: 2n * UNITS }] : []),
      { type: borrow, asset: LUMENS, units: 10n ** 7n },
    ]),
  );
  const pool = await readBlendPool(view, POOL);
  const { value: state } = await snapshot(testnet.reads, (at, ledger) =>
    readBlendState(at, ledger, pool, owner),
  );
  const most = limitOf(state, { action: 'borrow', index: pool.assets.indexOf(LUMENS) });
  if (most === null) throw new Error('Blend would lend nothing');
  const borrowed = await borrower.act(
    blendCall(POOL, owner, [{ type: borrow, asset: LUMENS, units: most }]),
  );
  const loan = { protocol: 'blend', pool: POOL } as const;
  // Below 1 is too late for whoever watches. Here that is the point.
  const net = await borrower.signAhead(loan, UNITS, { limit: WAD, ledgers: DAY, from });

  const begin = performance.now();
  for (;;) {
    const health = await readHealth(testnet.reads, loan, owner);
    if (health !== null && health < WAD) break;
    if (performance.now() - begin > PATIENCE) throw new SlowInterest('health did not fall below 1');
    await sleep(5_000);
  }
  const waited = performance.now() - begin;

  const auction = await lender.act(await auctionOf(testnet, owner, from));
  const look = await lookAfter(testnet, net);
  if (look.state !== 'sent' || !look.calledOff) throw new Error(`the net is ${look.state}`);
  // Collateral that pays also stops counting, so the same amount lifts health less.
  const enough = from === 'loan' ? WAD : parseWad('1.05');
  if (look.after !== null && look.after <= enough) throw new Error('it is still low');
  const settle = async () => {
    // More than it owes, so that nothing is left, and the dollars go back to where they came from.
    const { repay, take } = BLEND_REQUEST;
    await borrower.act(
      blendCall(POOL, owner, [
        { type: repay, asset: LUMENS, units: 2n * most },
        { type: take, asset: DOLLARS, units: 2n * dollars },
        { type: take, asset: LUMENS, units: 2n * UNITS },
      ]),
    );
    const back = await dollarsOf(owner);
    await borrower.act(sendDollars(owner, lender.owner, back));
    await lender.settle(loan);
  };
  await settle().catch(() => undefined);
  return {
    borrowed: borrowed.hash,
    auction: auction.hash,
    rescue: look.receipt.hash,
    before: look.health,
    after: look.after,
    waited,
  };
}

const sendDollars = (from: string, to: string, units: bigint): ContractCall => ({
  contract: DOLLARS,
  method: 'transfer',
  args: [encode.address(from), encode.address(to), encode.i128(units)],
});

/** The call that opens a liquidation, with the share of the loan that Blend finds fair. */
async function auctionOf(
  { reads }: Testnet,
  owner: string,
  from: 'wallet' | 'loan',
): Promise<ContractCall> {
  for (let share = 1; share <= 100; share++) {
    const call = {
      contract: POOL,
      method: 'new_auction',
      args: [
        encode.u32(0),
        encode.address(owner),
        encode.vec([encode.address(LUMENS)]),
        encode.vec([DOLLARS, ...(from === 'loan' ? [LUMENS] : [])].map(encode.address)),
        encode.u32(share),
      ],
    };
    try {
      await reads.simulate(call);
      return call;
    } catch (error) {
      if (!(error instanceof ContractError)) throw error;
    }
  }
  throw new Error('Blend would not open a liquidation');
}
