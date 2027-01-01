import {
  ContractError,
  encode,
  replay,
  type Recording,
  type Transport,
} from '@akkuea/safer-soroban';
import { positionTokens } from '@akkuea/safer-xoxno';
import { xdr } from '@stellar/stellar-sdk';
import blend from '../../verify/test/fixtures/blend-mainnet.json';
import xoxno from '../../xoxno/test/fixtures/xoxno-mainnet.json';

/** Whoever really holds the recorded positions, the recordings call them this. */
export const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

const ORACLE = 'CCVTVW2CVA7JLH4ROQGP3CU4T3EXVCK66AZGSM4MUQPXAI4QHCZPOATS';
const XLM = 'CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA';
const USDC = 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75';
const EURC = 'CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV';
const SYMBOLS: Readonly<Record<string, string>> = {
  [XLM]: 'native',
  [USDC]: 'USDC',
  [EURC]: 'EURC',
  CBSJZEIO5C7KC2SF3MKSNXXJSW5G3VTNBX4ATMKUI3B2MR4JKM4R26YF: 'USDT0',
  CBZ4DCE7PYMUTOAKKUTRSUPT3FJFVOWCSKWUM5A72D6SAVMUJE5JN2PJ: 'USST',
  CCCRWH6Q3FNP3I2I57BDLM5AFAT7O6OF6GKQOC6SSJNDAVRZ57SPHGU2: 'PYUSD',
};

const { address, struct, u32, vec } = encode;

/**
 * Two positions as they were on mainnet, under one address. The recordings hold what the protocols
 * said. What they left out, such as the names of the tokens, is added here.
 */
export function recordedNetwork(): Transport & { calls: string[] } {
  const recordings: readonly Recording[] = [xoxno, blend];
  const sequence = blend.ledger.sequence;
  const calls: string[] = [];

  const added = (contract: string, method: string): xdr.ScVal | null => {
    // One account, whose number is lost: 0.
    if (contract === positionTokens.mainnet) return u32(method === 'balance' ? 1 : 0);
    if (method === 'get_account_attributes') return struct({ spoke_id: u32(1) });
    // The first spoke on mainnet, on 28 December 2026.
    if (method === 'get_spoke') {
      return struct({
        liquidation_target_hf_wad: encode.i128(1_150000000000000000n),
        hf_for_max_bonus_wad: encode.i128(900000000000000000n),
        liquidation_bonus_factor_bps: u32(1500),
      });
    }
    if (method === 'get_borrow_rate') return encode.i128(80_000000000000000000000000n);
    if (method === 'get_deposit_rate') return encode.i128(30_000000000000000000000000n);
    if (method === 'symbol') return encode.string(SYMBOLS[contract] ?? '');
    if (method === 'decimals' && contract === ORACLE) return u32(7);
    if (method === 'get_config')
      return struct({ oracle: address(ORACLE), status: u32(0), bstop_rate: u32(2_000_000) });
    if (method === 'get_reserve_list') return vec([address(XLM), address(USDC), address(EURC)]);
    return null;
  };

  return {
    calls,
    latestLedger: () => Promise.resolve(blend.ledger),
    async simulate(call) {
      calls.push(`${call.method} on ${call.contract}`);
      const value = added(call.contract, call.method);
      if (value) return { ledger: sequence, value };
      const tries = await Promise.allSettled(
        recordings.map((recording) => replay(recording).simulate(call)),
      );
      const found = tries.find((result) => result.status === 'fulfilled');
      const refusal = tries.find(
        (result) => result.status === 'rejected' && result.reason instanceof ContractError,
      );
      if (refusal?.status === 'rejected') throw refusal.reason;
      if (!found) throw new Error(`not recorded: ${call.method} on ${call.contract}`);
      return { ledger: sequence, value: found.value.value };
    },
  };
}

/** A network where one call answers something else. */
export function altered(
  network: Transport,
  method: string,
  answer: (value: xdr.ScVal) => xdr.ScVal,
): Transport {
  return {
    latestLedger: () => network.latestLedger(),
    async simulate(call) {
      const seen = await network.simulate(call);
      return call.method === method ? { ...seen, value: answer(seen.value) } : seen;
    },
  };
}

/** The oracle of Blend has no price. */
export const noPrice = xdr.ScVal.scvVoid();

/** XOXNO accepts the price of none of its markets. */
export function refused(markets: xdr.ScVal): xdr.ScVal {
  if (markets.type !== 'scvVec') throw new Error('expected a list of markets');
  return vec(
    (markets.vec ?? []).map((market) => {
      if (market.type !== 'scvMap') throw new Error('expected a market');
      const fields = (market.map ?? []).map(({ key, val }) => {
        const isValid = key.type === 'scvSymbol' && key.sym.toString() === 'valid';
        return new xdr.ScMapEntry({ key, val: isValid ? encode.bool(false) : val });
      });
      return xdr.ScVal.scvMap(fields);
    }),
  );
}
