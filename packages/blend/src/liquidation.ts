/**
 * What a liquidation costs on Blend. This file asks nothing of the network and needs no Stellar
 * library, so a browser can load it alone.
 */
import {
  mulDiv,
  parseWad,
  total,
  WAD,
  type Leg,
  type Liquidation,
  type Position,
} from '@akkuea/safer-core';

/**
 * Blend auctions the loan. The collateral on offer grows from nothing to all of the lot over 200
 * ledgers. Then the debt to pay for it shrinks to nothing over 200 more.
 */
const HALF_WAY = 200;

/** A liquidation has to leave health between these, unless it closes the whole loan. */
const LEAST_HEALTH = parseWad('1.03');
const MOST_HEALTH = parseWad('1.15');

/** What an auction offers. A liquidator chooses it. */
export interface Offer {
  readonly debt: readonly Leg[];
  readonly collateral: readonly Leg[];
  /** How much of that debt, from 1 to 100. */
  readonly percent: number;
}

/**
 * What an auction moves if somebody takes it after 200 ledgers, or `null` when the pool refuses to
 * open it. Follows `create_user_liq_auction_data` in blend-contracts-v2,
 * pool/src/auctions/user_liquidation_auction.rs, but in USD instead of shares.
 */
export function auction(
  position: Position,
  { debt, collateral, percent }: Offer,
): Liquidation | null {
  const [owed, held] = [total(debt, 'value'), total(collateral, 'value')];
  if (owed === 0n || held === 0n) return null;
  const isAllCollateral = held === total(position.collateral, 'value');
  const isEverything = isAllCollateral && owed === total(position.debt, 'value');
  // Asking for more than 95% of everything closes the loan. Then the pool judges it as 95%.
  const closes = isEverything && percent > 95;
  const share = (WAD * BigInt(closes ? 95 : percent)) / 100n;

  // The lot is worth the debt and half of what the factors leave as a margin.
  const counted = mulDiv(total(collateral, 'weighted'), WAD, held, 'down');
  const weight = mulDiv(total(debt, 'weighted'), WAD, owed, 'down');
  const incentive = WAD + (WAD - mulDiv(counted, WAD, weight, 'up')) / 2n;
  const repaid = mulDiv(owed, share, WAD, 'down');
  const worth = mulDiv(repaid, incentive, WAD, 'down');
  if (worth > held && !isAllCollateral) return null;
  const taken = worth > held ? held : worth;

  const left = total(position.collateral, 'weighted') - mulDiv(taken, counted, WAD, 'down');
  const due = total(position.debt, 'weighted') - mulDiv(repaid, weight, WAD, 'down');
  const health = due > 0n ? mulDiv(left > 0n ? left : 0n, WAD, due, 'down') : null;
  const isTooLarge = health === null || health > MOST_HEALTH;
  if (closes) return worth < held && isTooLarge ? null : { repaid: owed, taken: held };
  return isTooLarge || health < LEAST_HEALTH ? null : { repaid, taken };
}

/**
 * The auction that would cost the borrower the most, which is also the one that pays a liquidator
 * the most. `null` when the pool would open none.
 */
export function costliestAuction(position: Position): (Liquidation & Offer) | null {
  let worst: (Liquidation & Offer) | null = null;
  for (const debt of choices(position.debt)) {
    for (const collateral of choices(position.collateral)) {
      let isPartial = false;
      for (let percent = 100; percent > 0 && !isPartial; percent -= 1) {
        const offer = { debt, collateral, percent };
        const quote = auction(position, offer);
        if (!quote) continue;
        // A smaller share of the same offer costs less, but a full close is another matter.
        isPartial = percent <= 95;
        if (!worst || quote.taken - quote.repaid > worst.taken - worst.repaid) {
          worst = { ...quote, ...offer };
        }
      }
    }
  }
  return worst;
}

/** What the same auction moves when somebody takes it this many ledgers after it opened. */
export function takenAfter({ repaid, taken }: Liquidation, ledgers: number): Liquidation {
  const part = (whole: bigint, share: number) =>
    (whole * BigInt(Math.min(HALF_WAY, Math.max(0, share)))) / BigInt(HALF_WAY);
  return { repaid: part(repaid, 2 * HALF_WAY - ledgers), taken: part(taken, ledgers) };
}

/** The first ledger, after an auction opened, in which taking it pays this much more than it costs. */
export function ledgersUntil({ repaid, taken }: Liquidation, gain: bigint): number {
  if (taken === 0n) return 2 * HALF_WAY;
  const wanted = mulDiv(repaid, WAD + gain, WAD, 'up');
  const ledgers = Number(mulDiv(wanted, BigInt(HALF_WAY), taken, 'up'));
  return Math.min(ledgers, HALF_WAY);
}

/** Every way to pick some of these legs, all of them first. */
function choices(legs: readonly Leg[]): (readonly Leg[])[] {
  return legs
    .reduce<(readonly Leg[])[]>((sets, leg) => [...sets.map((set) => [...set, leg]), ...sets], [[]])
    .filter((set) => set.length > 0);
}
