import { callFor, type LoanId, type Payment } from '@akkuea/safer-actions';
import { mulDiv, rescale, total, WAD, type Leg, type Position } from '@akkuea/safer-core';
import { anyLedger, ContractError, decode, encode, type Transport } from '@akkuea/safer-soroban';

/** What one payment from the wallet of a borrower would do for their loan today. */
export interface Rescue {
  /** How much higher health would be, as a wad: 0.1 is a tenth higher. `null` once nothing is owed. */
  readonly lift: bigint | null;
  /** What it is worth, in dollars, as a wad. */
  readonly worth: bigint;
  /** What the contract said to it. */
  readonly accepted: boolean;
}

/** Whether a safety net signed today would work, with what is in the wallet. `null` when it holds nothing. */
export type Readiness = Readonly<Record<FromWallet, Rescue | null>>;
type FromWallet = Exclude<Payment['kind'], 'offset'>;

/** An account of Stellar cannot spend its last XLM. This is more than what most of them must keep. */
const KEEP = 10n;

/**
 * Looks in the wallet of a borrower for what they owe, and for what they left as collateral. Then it asks
 * the contract on mainnet whether it would take that as a payment. Simulations: nobody signs, and
 * nothing is sent.
 */
export async function readinessOf(
  transport: Transport,
  { loan, owner, position }: { loan: LoanId; owner: string; position: Position },
  lumens: string,
): Promise<Readiness> {
  const view = anyLedger(transport);
  const spareOf = async (asset: string): Promise<bigint> => {
    const [decimals, balance] = await Promise.all([
      view({ contract: asset, method: 'decimals' }, decode.u32),
      view(
        { contract: asset, method: 'balance', args: [encode.address(owner)] },
        decode.i128,
      ).catch(noneWithoutTrustline),
    ]);
    const spare = asset === lumens ? balance - KEEP * 10n ** BigInt(decimals) : balance;
    return spare > 0n ? rescale(spare, decimals, 18, 'down') : 0n;
  };

  /** The payment that does the most, of one kind. */
  const best = async (kind: FromWallet, legs: readonly Leg[]): Promise<Rescue | null> => {
    let most: { rescue: Omit<Rescue, 'accepted'>; payment: Payment } | null = null;
    for (const leg of legs) {
      if (leg.amount === 0n || leg.weighted === 0n) continue;
      const spare = await spareOf(leg.asset);
      const amount = kind === 'repay' && spare > leg.amount ? leg.amount : spare;
      const worth = mulDiv(leg.value, amount, leg.amount, 'down');
      if (worth === 0n || (most && worth <= most.rescue.worth)) continue;
      const lift = liftOf(position, kind, mulDiv(leg.weighted, amount, leg.amount, 'down'));
      const decimals = await view({ contract: leg.asset, method: 'decimals' }, decode.u32);
      const units = rescale(amount, 18, decimals, 'down');
      if (units === 0n) continue;
      most = { rescue: { lift, worth }, payment: { kind, loan, owner, market: leg.market, units } };
    }
    if (!most) return null;
    const call = await callFor(view, most.payment, 'mainnet');
    const accepted = await transport.simulate(call).then(
      () => true,
      (error: unknown) => {
        if (error instanceof ContractError) return false;
        throw error;
      },
    );
    return { ...most.rescue, accepted };
  };
  return {
    repay: await best('repay', position.debt),
    add: await best('add', position.collateral),
  };
}

/** Health is what the collateral counts for over what the debt counts for. */
function liftOf({ collateral, debt }: Position, kind: FromWallet, weight: bigint): bigint | null {
  if (kind === 'add') return mulDiv(weight, WAD, total(collateral, 'weighted'), 'down');
  const left = total(debt, 'weighted') - weight;
  return left <= 0n ? null : mulDiv(weight, WAD, left, 'down');
}

/** The contract of a Stellar asset refuses to talk about an account that cannot hold it. */
function noneWithoutTrustline(error: unknown): bigint {
  if (error instanceof ContractError) return 0n;
  throw error;
}

/** A payment that lifts health by a tenth or more, and that the contract would take. */
export const helps = (rescue: Rescue | null): boolean =>
  rescue !== null && rescue.accepted && (rescue.lift === null || rescue.lift >= WAD / 10n);

/** How many could lift their health by a tenth or more today, and how. */
export function summarize(all: readonly Readiness[]): {
  readonly repay: number;
  readonly add: number;
  readonly either: number;
} {
  const count = (holds: (one: Readiness) => boolean) => all.filter(holds).length;
  return {
    repay: count(({ repay }) => helps(repay)),
    add: count(({ add }) => helps(add)),
    either: count(({ repay, add }) => helps(repay) || helps(add)),
  };
}
