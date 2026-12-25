import { mulDiv, WAD } from './fixed.ts';
import { createPosition, total, type Leg, type Position } from './position.ts';

/**
 * How far one asset's price can move, with every other price still, before the position can be
 * liquidated.
 */
export type LiquidationPoint =
  /** It can be liquidated now. */
  | { readonly kind: 'liquidatable' }
  /** No price of this asset alone leads to liquidation. */
  | { readonly kind: 'unreachable' }
  /**
   * The last safe price, as a multiple of the current one: 0.8 means the price can fall by 20%, and
   * 1.3, for a borrowed asset, that it can rise by 30%. Rounded toward the current price.
   */
  | { readonly kind: 'price'; readonly multiple: bigint };

export function liquidationPoint(position: Position, asset: string): LiquidationPoint {
  const [collateral, otherCollateral] = split(position.collateral, asset);
  const [debt, otherDebt] = split(position.debt, asset);

  if (collateral + otherCollateral < debt + otherDebt) return { kind: 'liquidatable' };

  // The position is safe while m * collateral + otherCollateral >= m * debt + otherDebt.
  const slope = collateral - debt;
  const gap = otherDebt - otherCollateral;
  if (slope > 0n && gap > 0n) {
    return { kind: 'price', multiple: mulDiv(gap, WAD, slope, 'up') };
  }
  if (slope < 0n) {
    return { kind: 'price', multiple: mulDiv(-gap, WAD, -slope, 'down') };
  }
  return { kind: 'unreachable' };
}

function split(legs: readonly Leg[], asset: string): [matching: bigint, others: bigint] {
  const matching = total(
    legs.filter((leg) => leg.asset === asset),
    'weighted',
  );
  return [matching, total(legs, 'weighted') - matching];
}

/**
 * The same position after prices move. `multiples` maps an asset to its new price as a multiple of
 * the current one, and assets it leaves out keep their price. Collateral rounds down and debt up.
 */
export function withPrices(position: Position, multiples: ReadonlyMap<string, bigint>): Position {
  const reprice = (rounding: 'down' | 'up') => (leg: Leg) => {
    const multiple = multiples.get(leg.asset) ?? WAD;
    return {
      ...leg,
      value: mulDiv(leg.value, multiple, WAD, rounding),
      weighted: mulDiv(leg.weighted, multiple, WAD, rounding),
    };
  };
  return createPosition({
    collateral: position.collateral.map(reprice('down')),
    debt: position.debt.map(reprice('up')),
  });
}
