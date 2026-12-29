import { pools } from '@akkuea/safer-blend';
import { healthFactor, mulDiv, parseWad, rescale, total, WAD } from '@akkuea/safer-core';
import {
  anyLedger,
  ContractError,
  decode,
  encode,
  type ContractCall,
  type Transport,
} from '@akkuea/safer-soroban';
import { controllers, positionTokens, readXoxnoAccountsOf } from '@akkuea/safer-xoxno';
import { readLoan } from './loan.ts';
import { BLEND_REQUEST, blendCall, hubOf, xoxnoAmounts, type LoanId } from './payment.ts';

/** The next thing to sign on the way to a practice loan, or the loan. */
export type PracticeStep =
  | { readonly step: 'fund' }
  | { readonly step: 'trust'; readonly trust: string }
  | { readonly step: 'supply' | 'borrow'; readonly call: ContractCall }
  | { readonly step: 'done'; readonly loan: LoanId };

/** The XLM of testnet, and the dollars that each protocol lends there. They are worth nothing. */
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const PLACES = {
  xoxno: {
    collateral: `hub1:${XLM}`,
    debt: 'hub1:CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA',
    dollars: 'USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
    /** What a borrowed dollar counts as, in thousandths. */
    weight: 1000n,
  },
  blend: {
    collateral: XLM,
    debt: 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU',
    dollars: 'USDC:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
    weight: 1053n,
  },
} as const;

/** The group of XOXNO's assets that has both. */
const SPOKE = 1;
/** Of the 10,000 XLM that a new account gets on testnet, so that it can have a loan in each protocol. */
const SUPPLY = 4_000n * 10n ** 7n;
/** Close enough to be interesting, and far enough for both protocols to lend. */
const HEALTH = parseWad('1.15');

const [POOL] = pools.testnet;

/**
 * Looks at the network and says what is missing for a practice loan. It keeps no notes, so it goes on
 * where somebody left off, and whoever opens the loan signs every step.
 */
export async function nextPracticeStep(
  reads: Transport,
  protocol: LoanId['protocol'],
  owner: string,
): Promise<PracticeStep> {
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
  if (!(await holds(XLM))) return { step: 'fund' };
  if ((await holds(protocol === 'xoxno' ? hubOf(debt).asset : debt)) === null) {
    return { step: 'trust', trust: dollars };
  }

  const person = encode.address(owner);
  let loan: LoanId;
  if (protocol === 'xoxno') {
    const { accounts } = await readXoxnoAccountsOf(view, positionTokens.testnet, owner);
    const newest = accounts.at(-1);
    if (newest === undefined) {
      const args = [person, encode.u64(0n), encode.u32(SPOKE), xoxnoAmounts(collateral, SUPPLY)];
      return { step: 'supply', call: { contract: controllers.testnet, method: 'supply', args } };
    }
    loan = { protocol, account: newest.toString() };
  } else {
    loan = { protocol, pool: POOL };
  }

  const { position } = (await readLoan(reads, loan, owner)).account;
  if (healthFactor(position) !== null) return { step: 'done', loan };
  if (position.collateral.length === 0) {
    const call = blendCall(POOL, owner, [
      { type: BLEND_REQUEST.add, asset: collateral, units: SUPPLY },
    ]);
    return { step: 'supply', call };
  }
  const most = mulDiv(total(position.collateral, 'weighted'), WAD, HEALTH, 'down');
  const units = rescale((most * 1000n) / weight, 18, 7, 'down');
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
