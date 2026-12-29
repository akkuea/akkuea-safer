import { callFor, type LoanId } from '@akkuea/safer-actions';
import { mulDiv, rescale, total, WAD, type Position } from '@akkuea/safer-core';
import { anyLedger, ContractError, decode, encode, type Transport } from '@akkuea/safer-soroban';

/** Whether somebody could sign a safety net today that would work, with what is in their wallet. */
export interface Readiness {
  /** The part of the debt that the wallet can repay with the same token, as a wad. 1 is all of it. */
  readonly share: bigint;
  /** What that is worth, in dollars, as a wad. */
  readonly worth: bigint;
  /** What the contract said to that repayment. `null` when there was nothing to ask. */
  readonly accepted: boolean | null;
}

/** An account of Stellar cannot spend its last XLM. This is more than what most of them must keep. */
const KEEP = 10n;
/** Less than a hundredth of the debt is not worth a signature. */
const LEAST = WAD / 100n;

const NOT_READY: Readiness = { share: 0n, worth: 0n, accepted: null };

/**
 * Looks in the wallet of a borrower for the token of their largest debt, and asks the contract on
 * mainnet whether it would take it. A simulation: nobody signs, and nothing is sent.
 */
export async function readinessOf(
  transport: Transport,
  { loan, owner, position }: { loan: LoanId; owner: string; position: Position },
  lumens: string,
): Promise<Readiness> {
  const view = anyLedger(transport);
  const [leg] = position.debt.toSorted((a, b) => (a.value > b.value ? -1 : 1));
  if (!leg || leg.amount === 0n) return NOT_READY;
  const { asset, market } = leg;
  const [decimals, balance] = await Promise.all([
    view({ contract: asset, method: 'decimals' }, decode.u32),
    view({ contract: asset, method: 'balance', args: [encode.address(owner)] }, decode.i128).catch(
      noneWithoutTrustline,
    ),
  ]);
  const spare = asset === lumens ? balance - KEEP * 10n ** BigInt(decimals) : balance;
  const owed = rescale(leg.amount, 18, decimals, 'down');
  const units = spare < owed ? spare : owed;
  if (units <= 0n) return NOT_READY;
  const worth = mulDiv(leg.value, units, owed, 'down');
  const share = mulDiv(worth, WAD, total(position.debt, 'value'), 'down');
  if (share < LEAST) return NOT_READY;

  const call = await callFor(view, { kind: 'repay', loan, owner, market, units }, 'mainnet');
  const accepted = await transport.simulate(call).then(
    () => true,
    (error: unknown) => {
      if (error instanceof ContractError) return false;
      throw error;
    },
  );
  return { share, worth, accepted };
}

/** The contract of a Stellar asset refuses to talk about an account that cannot hold it. */
function noneWithoutTrustline(error: unknown): bigint {
  if (error instanceof ContractError) return 0n;
  throw error;
}

/** How many could repay a hundredth, a tenth and all of it, how many the contract took, and the dollars. */
export function summarize(all: readonly Readiness[]): {
  readonly some: number;
  readonly tenth: number;
  readonly whole: number;
  readonly accepted: number;
  readonly worth: bigint;
} {
  const count = (holds: (one: Readiness) => boolean) => all.filter(holds).length;
  return {
    some: count(({ share }) => share >= LEAST),
    tenth: count(({ share }) => share >= WAD / 10n),
    // One unit of rounding is not a debt.
    whole: count(({ share }) => share >= WAD - WAD / 1_000_000n),
    accepted: count(({ accepted }) => accepted === true),
    worth: all.reduce((sum, { worth }) => sum + worth, 0n),
  };
}
