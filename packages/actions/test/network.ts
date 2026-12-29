import { ContractError, encode, type ContractCall, type Transport } from '@akkuea/safer-soroban';
import { positionTokens } from '@akkuea/safer-xoxno';
import { xdr } from '@stellar/stellar-sdk';
import recording from '../../xoxno/test/fixtures/xoxno-127.json';

const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const [positions = '', health = '', markets = ''] = Object.values(recording.calls);
const parse = (text: string) => xdr.ScVal.fromXdr(text, 'base64');
const items = (value: xdr.ScVal) => (value.type === 'scvVec' ? [...(value.vec ?? [])] : []);

/** XOXNO on testnet, as far as somebody has got with a practice loan. */
export function network(progress: {
  xlm?: bigint;
  trusts?: boolean;
  supplied?: boolean;
  owes?: boolean;
  /** Dollars that each group of XOXNO has already lent, of the 10,000 that it may. */
  lent?: Record<number, bigint>;
}) {
  const { xlm = 0n, trusts = false, supplied = false, owes = false, lent = {} } = progress;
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
          borrowed_scaled_ray: encode.i128((lent[spoke] ?? 0n) * 10n ** 27n),
        });
      }
      case 'get_account_positions':
        return encode.vec([
          collateral ?? encode.nothing,
          (owes ? debt : undefined) ?? xdr.ScVal.scvMap([]),
        ]);
      case 'get_market_indexes_detailed': {
        // One state for each market asked for: XLM comes first in the recording.
        const asked = items(args[0] ?? encode.nothing).length;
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
