import { ContractError, encode, type ContractCall, type Transport } from '@akkuea/safer-soroban';
import { positionTokens } from '@akkuea/safer-xoxno';
import { scValToNative, xdr } from '@stellar/stellar-sdk';
import recording from '../../xoxno/test/fixtures/xoxno-127.json';

const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const RAY = 10n ** 27n;
const [positions = '', health = '', markets = ''] = Object.values(recording.calls);
const parse = (text: string) => xdr.ScVal.fromXdr(text, 'base64');
const items = (value: xdr.ScVal) => (value.type === 'scvVec' ? [...(value.vec ?? [])] : []);

/** The same positions with this many thousandths of every amount. */
function scaled(value: xdr.ScVal, thousandths: bigint): xdr.ScVal {
  if (thousandths === 1000n) return value;
  if (value.type === 'scvI128') {
    return encode.i128(((scValToNative(value) as bigint) * thousandths) / 1000n);
  }
  if (value.type !== 'scvMap') return value;
  return xdr.ScVal.scvMap(
    (value.map ?? []).map(
      ({ key, val }) => new xdr.ScMapEntry({ key, val: scaled(val, thousandths) }),
    ),
  );
}

/** The same collateral, and some of what the account owes. */
function withReserve(held: xdr.ScVal, debt: xdr.ScVal | undefined, dollars: bigint): xdr.ScVal {
  const [owed] = debt?.type === 'scvMap' ? (debt.map ?? []) : [];
  if (dollars === 0n || !owed || held.type !== 'scvMap') return held;
  const val = encode.struct({
    liquidation_bonus: encode.u32(400),
    liquidation_threshold: encode.u32(8_000),
    loan_to_value: encode.u32(7_600),
    scaled_amount: encode.i128(dollars * RAY),
  });
  return xdr.ScVal.scvMap([...(held.map ?? []), new xdr.ScMapEntry({ key: owed.key, val })]);
}

/** XOXNO on testnet, as far as somebody has got with a practice loan. */
export function network(progress: {
  xlm?: bigint;
  trusts?: boolean;
  supplied?: boolean;
  owes?: boolean;
  /** Dollars that each group of XOXNO has already lent, of the 10,000 that it may, without interest. */
  lent?: Record<number, bigint>;
  /** Interest on those dollars so far, in thousandths. */
  interest?: bigint;
  /** The group of the account. */
  spoke?: number;
  /** What the account holds and owes, in thousandths of the recording. */
  holds?: bigint;
  still?: bigint;
  /** Dollars that the account also holds as collateral. It owes about 1,005. */
  reserve?: bigint;
}) {
  const { xlm = 0n, trusts = false, supplied = false, owes = false, lent = {} } = progress;
  const { interest = 0n, spoke: group = 1 } = progress;
  const { holds = 1000n, still = 1000n, reserve = 0n } = progress;
  const [collateral, debt] = items(parse(positions));
  const answer = (call: ContractCall): xdr.ScVal => {
    const { contract, method, args = [] } = call;
    if (contract === positionTokens.testnet) {
      return encode.u32(method === 'balance' ? (supplied ? 1 : 0) : 127);
    }
    switch (method) {
      case 'balance':
        if (contract !== XLM && !trusts) throw new ContractError(call, 1, 13, 'no trustline');
        return encode.i128(xlm);
      case 'get_spoke_asset':
        return encode.struct({ borrow_cap: encode.i128(10_000n * 10n ** 7n) });
      case 'get_spoke_usage': {
        const spoke = args[0]?.type === 'scvU32' ? args[0].u32 : 0;
        return encode.struct({
          borrowed_scaled_ray: encode.i128((lent[spoke] ?? 0n) * RAY),
        });
      }
      case 'get_account_attributes':
        return encode.struct({ spoke_id: encode.u32(group) });
      case 'get_account_positions':
        return encode.vec([
          withReserve(scaled(collateral ?? encode.nothing, holds), debt, reserve),
          scaled((owes ? debt : undefined) ?? xdr.ScVal.scvMap([]), still),
        ]);
      case 'get_market_indexes_detailed': {
        // One state for each market asked for: XLM comes first in the recording. Dollars alone are asked
        // for to see how much a group has lent.
        const asked = items(args[0] ?? encode.nothing).length;
        if (
          asked === 1 &&
          !JSON.stringify(scValToNative(args[0] ?? encode.nothing)).includes(XLM)
        ) {
          return encode.vec([
            encode.struct({
              supply_index: encode.i128(RAY),
              borrow_index: encode.i128(RAY + (RAY * interest) / 1000n),
              price_wad: encode.i128(10n ** 18n),
              price_timestamp: encode.u64(0n),
              valid: xdr.ScVal.scvBool(true),
              error_code: encode.nothing,
            }),
          ]);
        }
        return encode.vec(items(parse(markets)).slice(0, asked));
      }
      default:
        return parse(health);
    }
  };
  const transport: Transport = {
    latestLedger: () => Promise.resolve(recording.ledger),
    // eslint-disable-next-line @typescript-eslint/require-await -- so that a throw rejects
    simulate: async (call) => ({ ledger: recording.ledger.sequence, value: answer(call) }),
  };
  return transport;
}
