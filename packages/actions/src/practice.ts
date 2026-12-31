import { pools } from '@akkuea/safer-blend';
import { healthFactor, mulDiv, parseWad, rescale, total, WAD } from '@akkuea/safer-core';
import {
  anyLedger,
  ContractError,
  decode,
  encode,
  type ContractCall,
  type Transport,
  type View,
} from '@akkuea/safer-soroban';
import {
  controllers,
  positionTokens,
  readSpokeOf,
  readXoxnoAccountsOf,
  readXoxnoMarkets,
} from '@akkuea/safer-xoxno';
import type { xdr } from '@stellar/stellar-sdk';
import { readLoan } from './loan.ts';
import { LUMENS } from './net.ts';
import { BLEND_REQUEST, blendCall, callFor, hubOf, xoxnoAmounts, type LoanId } from './payment.ts';

/**
 * The next thing to sign on the way to a practice loan, or the loan. To reach a higher health, `borrow` gives
 * back a part instead.
 */
export type PracticeStep =
  | { readonly step: 'fund' }
  | { readonly step: 'trust'; readonly trust: string }
  | { readonly step: 'supply' | 'borrow'; readonly call: ContractCall }
  | { readonly step: 'done'; readonly loan: LoanId };

/** The dollars that each protocol lends on testnet. They are worth nothing. */
const PLACES = {
  xoxno: {
    collateral: `hub1:${LUMENS}`,
    debt: 'hub1:CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA',
    dollars: 'USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
    /** What a borrowed dollar counts as, in thousandths. */
    weight: 1000n,
  },
  blend: {
    collateral: LUMENS,
    debt: 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU',
    dollars: 'USDC:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
    weight: 1053n,
  },
} as const;

/** The groups of XOXNO's assets that have both. Each lends a limited amount of dollars. */
const SPOKES = [1, 2, 3] as const;
/** What a group has to have left to lend, with 7 decimals. A few times what a practice loan takes. */
const ROOM = 100n * 10n ** 7n;
/**
 * Of the 10,000 XLM that a new account gets on testnet. Little, because the test markets are small and
 * everybody shares them, and more than the least that XOXNO asks for.
 */
const SUPPLY = 400n * 10n ** 7n;
const RAY = 10n ** 27n;
/** Healthy, and near enough for a fall to matter. */
const HEALTH = parseWad('1.30');
/** The healths that a copy of a loan can have: XOXNO lends nothing below 1.0971. */
export const COPIES = { lowest: parseWad('1.15'), highest: parseWad('10') } as const;
/** Above this only the interest of the last seconds is owed, so the loan was paid back and starts over. */
const PAID_BACK = parseWad('100');
/** How low somebody can bring it by taking collateral out. XOXNO allows nothing below 1.0971. */
export const FALLEN = { xoxno: parseWad('1.10'), blend: parseWad('1.045') } as const;

const [POOL] = pools.testnet;

/**
 * Looks at the network and says what is missing for a practice loan. It keeps no notes, so it goes on
 * where somebody left off, and whoever opens the loan signs every step.
 *
 * With `like`, the loan ends with that health, also one that was open with another: to practise with a copy
 * of a real one. It has to be one of {@link COPIES}.
 */
export async function nextPracticeStep(
  reads: Transport,
  protocol: LoanId['protocol'],
  owner: string,
  like?: bigint,
): Promise<PracticeStep> {
  if (like !== undefined && (like < COPIES.lowest || like > COPIES.highest)) {
    throw new RangeError('a practice loan cannot have that health');
  }
  const view = anyLedger(reads);
  const { collateral, debt, dollars, weight } = PLACES[protocol];
  const holds = async (asset: string) => {
    try {
      return await view(
        { contract: asset, method: 'balance', args: [encode.address(owner)] },
        decode.i128,
      );
    } catch (error) {
      // The contract of a Stellar asset refuses to talk about an account that cannot hold it.
      if (error instanceof ContractError) return null;
      throw error;
    }
  };
  if (!(await holds(LUMENS))) return { step: 'fund' };
  if ((await holds(protocol === 'xoxno' ? hubOf(debt).asset : debt)) === null) {
    return { step: 'trust', trust: dollars };
  }

  const person = encode.address(owner);
  const openIn = (spoke: number): PracticeStep => {
    const args = [person, encode.u64(0n), encode.u32(spoke), xoxnoAmounts(collateral, SUPPLY)];
    return { step: 'supply', call: { contract: controllers.testnet, method: 'supply', args } };
  };
  let loan: LoanId;
  if (protocol === 'xoxno') {
    const { accounts } = await readXoxnoAccountsOf(view, positionTokens.testnet, owner);
    const newest = accounts.at(-1);
    // When none has room, the first one says so better than we would.
    if (newest === undefined) return openIn((await spokeWithRoom(view, debt, SPOKES)) ?? SPOKES[0]);
    loan = { protocol, account: newest.toString() };
  } else {
    loan = { protocol, pool: POOL };
  }

  const { position } = (await readLoan(reads, loan, owner)).account;
  const health = healthFactor(position);
  const goal = like ?? HEALTH;
  const isOpen = health !== null && health < PAID_BACK;
  const off = isOpen ? health - goal : 0n;
  // A hundredth of difference is what prices do between two steps.
  if (isOpen && (like === undefined || (off < 0n ? -off : off) * 100n <= goal)) {
    return { step: 'done', loan };
  }
  if (loan.protocol === 'xoxno') {
    // Somebody can fill the group between two steps. An account stays in its group, so this opens another.
    const account = BigInt(loan.account);
    const mine = await readSpokeOf(view, { controller: controllers.testnet, account });
    const order = [...new Set([...(mine === null ? [] : [mine]), ...SPOKES])];
    const spoke = await spokeWithRoom(view, debt, order);
    if (spoke !== null && spoke !== mine) return openIn(spoke);
  }
  // Whoever made an earlier loan fall took some of this out.
  const held = position.collateral.find(({ market }) => market === collateral)?.amount ?? 0n;
  const missing = SUPPLY - rescale(held, 18, 7, 'up');
  if (missing > SUPPLY / 20n) {
    const add = { kind: 'add', loan, owner, market: collateral, units: missing } as const;
    return { step: 'supply', call: await callFor(view, add) };
  }
  const most = mulDiv(total(position.collateral, 'weighted'), WAD, goal, 'down');
  const owed = total(position.debt, 'weighted');
  const [owes] = position.debt;
  if (isOpen && owes && owed > most) {
    const back = mulDiv(owes.amount, owed - most, owes.weighted, 'up');
    const units = rescale(back, 18, 7, 'up');
    const repay = { kind: 'repay', loan, owner, market: owes.market, units } as const;
    return { step: 'borrow', call: await callFor(view, repay) };
  }
  const units = rescale(((most - owed) * 1000n) / weight, 18, 7, 'down');
  const call: ContractCall =
    protocol === 'blend'
      ? blendCall(POOL, owner, [{ type: BLEND_REQUEST.borrow, asset: debt, units }])
      : {
          contract: controllers.testnet,
          method: 'borrow',
          args: [
            person,
            encode.u64(BigInt(loan.protocol === 'xoxno' ? loan.account : 0)),
            xoxnoAmounts(debt, units),
            encode.nothing,
          ],
        };
  return { step: 'borrow', call };
}

/** The first group of `order` that can still lend. */
async function spokeWithRoom(
  view: View,
  market: string,
  order: readonly number[],
): Promise<number | null> {
  const { hub, asset } = hubOf(market);
  const key = encode.struct({ hub_id: encode.u32(hub), asset: encode.address(asset) });
  const markets = await readXoxnoMarkets(view, controllers.testnet, [{ hub_id: hub, asset }]);
  const { borrow_index = RAY } = markets.get(market) ?? {};
  for (const spoke of order) {
    const ask = <T>(method: string, read: (value: xdr.ScVal) => T) =>
      view({ contract: controllers.testnet, method, args: [encode.u32(spoke), key] }, read);
    const [{ borrow_cap }, { borrowed_scaled_ray }] = await Promise.all([
      ask('get_spoke_asset', decode.struct({ borrow_cap: decode.i128 })),
      ask('get_spoke_usage', decode.struct({ borrowed_scaled_ray: decode.i128 })),
    ]);
    // The cap counts the interest too, and it is not in the usage.
    const owed = rescale(mulDiv(borrowed_scaled_ray, borrow_index, RAY, 'up'), 27, 7, 'up');
    if (borrow_cap - owed > ROOM) return spoke;
  }
  return null;
}

/** Takes collateral out of a practice loan, to its owner. */
export function takeOut(loan: LoanId, owner: string, units: bigint): ContractCall {
  const market = PLACES[loan.protocol].collateral;
  if (loan.protocol === 'blend') {
    return blendCall(loan.pool, owner, [{ type: BLEND_REQUEST.take, asset: market, units }]);
  }
  return {
    contract: controllers.testnet,
    method: 'withdraw',
    args: [
      encode.address(owner),
      encode.u64(BigInt(loan.account)),
      xoxnoAmounts(market, units),
      encode.nothing,
    ],
  };
}

/**
 * Takes out the collateral that brings a practice loan down to {@link FALLEN}. Nobody can move a price
 * on testnet, so this is how a loan falls there: for real, and by its owner's hand.
 */
export async function fallOf(
  reads: Transport,
  loan: LoanId,
  owner: string,
): Promise<{ readonly call: ContractCall; readonly units: bigint } | null> {
  const { position } = (await readLoan(reads, loan, owner)).account;
  const health = healthFactor(position);
  const target = FALLEN[loan.protocol];
  const market = PLACES[loan.protocol].collateral;
  const leg = position.collateral.find((candidate) => candidate.market === market);
  if (health === null || health <= target || !leg) return null;
  const away = mulDiv(total(position.collateral, 'weighted'), health - target, health, 'down');
  if (away >= leg.weighted) return null;
  const units = rescale(mulDiv(leg.amount, away, leg.weighted, 'down'), 18, 7, 'down');
  return { call: takeOut(loan, owner, units), units };
}

/**
 * Repays with all that the wallet holds of what a practice loan owes. The test markets lend a limited
 * amount and everybody shares them, so whoever is done gives it back.
 */
export async function settlementOf(
  reads: Transport,
  loan: LoanId,
  owner: string,
): Promise<ContractCall | null> {
  const { account } = await readLoan(reads, loan, owner);
  const [debt] = account.position.debt;
  if (!debt) return null;
  const view = anyLedger(reads);
  const units = await view(
    { contract: debt.asset, method: 'balance', args: [encode.address(owner)] },
    decode.i128,
  );
  if (units <= 0n) return null;
  return callFor(view, { kind: 'repay', loan, owner, market: debt.market, units });
}
