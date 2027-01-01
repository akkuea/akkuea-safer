import { describe, expect, test } from 'bun:test';
import { pools } from '@akkuea/safer-blend';
import { ContractError, encode, type ContractCall } from '@akkuea/safer-soroban';
import { controllers, vaults } from '@akkuea/safer-xoxno';
import { Address, Keypair, scValToNative, xdr } from '@stellar/stellar-sdk';
import { callFor, NetError, netFromText, termsOf } from '../src/index.ts';
import { isCancel, nothingFor } from '../src/net.ts';
import {
  BLEND_REQUEST,
  blendCall,
  offsetBlend,
  offsetXoxno,
  xoxnoAmounts,
} from '../src/payment.ts';
import { transfer, unsigned } from './fake.ts';

const [POOL] = pools.testnet;
const USDC = 'CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU';
const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const owner = Keypair.random().publicKey();
const thief = Keypair.random().publicKey();
const { address, u32, u64, vec } = encode;

const invoke = ({ contract, method, args = [] }: ContractCall) =>
  new xdr.InvokeContractArgs({
    contractAddress: new Address(contract).toScAddress(),
    functionName: method,
    args: [...args],
  });
const entryFor = (call: ContractCall, payments?: xdr.InvokeContractArgs[]) =>
  unsigned(owner, invoke(call), payments).toXdr('base64');

const repay = { type: 5, asset: USDC, units: 100n };
const onBlend = blendCall(POOL, owner, [repay]);
const onXoxno: ContractCall = {
  contract: controllers.testnet,
  method: 'repay',
  args: [address(owner), u64(7n), xoxnoAmounts(`hub2:${USDC}`, 100n)],
};

const onAsset = (from: string, to: string, units: bigint): ContractCall => ({
  contract: USDC,
  method: 'transfer',
  args: [address(from), address(to), encode.i128(units)],
});
const pays = (to: string) => [transfer(USDC, owner, 100n, to)];

/** The repayment on XOXNO, with one part of it changed. */
function xoxnoWith({
  caller = address(owner),
  hub = u32(2),
  asset = address(USDC),
  units = encode.i128(100n),
  more = 0,
  rest = 0,
}: Partial<Record<'caller' | 'hub' | 'asset' | 'units', xdr.ScVal>> & {
  more?: number;
  rest?: number;
}): ContractCall {
  const payment = vec([encode.struct({ hub_id: hub, asset }), units]);
  return {
    ...onXoxno,
    args: [
      caller,
      u64(7n),
      vec(Array.from({ length: 1 + more }, () => payment)),
      ...Array.from({ length: rest }, () => u32(1)),
    ],
  };
}

/** The repayment on Blend, with one part of it changed. */
const blendWith = ({
  from = owner,
  spender = owner,
  asset = address(USDC),
  units = encode.i128(100n),
  more = 0,
  rest = 0,
}: {
  from?: string;
  spender?: string;
  asset?: xdr.ScVal;
  units?: xdr.ScVal;
  more?: number;
  rest?: number;
}): ContractCall => ({
  ...onBlend,
  args: [
    address(from),
    address(spender),
    address(owner),
    vec([
      encode.struct({ address: asset, amount: units, request_type: u32(5) }),
      // The first of them calls off a liquidation, which is allowed. Nothing is after that.
      ...Array.from({ length: more }, () =>
        encode.struct({ address: asset, amount: encode.i128(0n), request_type: u32(9) }),
      ),
    ]),
    ...Array.from({ length: rest }, () => u32(1)),
  ],
});

const { rootInvocation, credentials } = unsigned(owner, invoke(onBlend), pays(POOL));
const entryOf = (by: xdr.SorobanCredentials, what: xdr.SorobanAuthorizedInvocation) =>
  new xdr.SorobanAuthorizationEntry({ credentials: by, rootInvocation: what }).toXdr('base64');
const bySource = entryOf(xdr.SorobanCredentials.sorobanCredentialsSourceAccount(), rootInvocation);
const byContract = unsigned(
  POOL,
  invoke({
    ...onBlend,
    args: [address(POOL), address(POOL), address(POOL), onBlend.args?.[3] ?? vec([])],
  }),
  [transfer(USDC, POOL, 100n, POOL)],
).toXdr('base64');
const creating = entryOf(
  credentials,
  new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeCreateContractHostFn(
      new xdr.CreateContractArgs({
        contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAsset(
          xdr.Asset.assetTypeNative(),
        ),
        executable: xdr.ContractExecutable.contractExecutableStellarAsset(),
      }),
    ),
    subInvocations: [],
  }),
);
const instead = entryOf(
  credentials,
  new xdr.SorobanAuthorizedInvocation({
    function: rootInvocation.function,
    subInvocations: [xdr.SorobanAuthorizationEntry.fromXdr(creating, 'base64').rootInvocation],
  }),
);
const [payment] = rootInvocation.subInvocations;
if (!payment) throw new Error('there is a payment');
const nested = entryOf(
  credentials,
  new xdr.SorobanAuthorizedInvocation({
    function: rootInvocation.function,
    subInvocations: [
      new xdr.SorobanAuthorizedInvocation({
        function: payment.function,
        subInvocations: [payment],
      }),
    ],
  }),
);

test('reads what a net pays from what was signed', () => {
  expect(termsOf(entryFor(onBlend))).toMatchObject({
    loan: { protocol: 'blend', pool: POOL },
    owner,
    market: USDC,
    asset: USDC,
    units: 100n,
    signed: false,
  });
  expect(termsOf(entryFor(onXoxno))).toMatchObject({
    loan: { protocol: 'xoxno', account: '7' },
    market: `hub2:${USDC}`,
    asset: USDC,
    units: 100n,
  });
});

describe('is nothing but one repayment, so it refuses', () => {
  const cases: [string, string][] = [
    ['a contract that nobody knows', entryFor({ ...onBlend, contract: XLM })],
    ['another method', entryFor({ ...onBlend, method: 'submit_with_allowance' })],
    [
      'a withdrawal to a thief',
      entryFor({
        ...onBlend,
        args: [address(owner), address(owner), address(thief), onBlend.args?.[3] ?? vec([])],
      }),
    ],
    ['a loan taken out', entryFor(blendCall(POOL, owner, [{ type: 4, asset: USDC, units: 100n }]))],
    [
      'something after the repayment',
      entryFor(blendCall(POOL, owner, [repay, { type: 3, asset: XLM, units: 1n }])),
    ],
    [
      'a liquidation called off with something else in it',
      entryFor(blendCall(POOL, owner, [repay, { type: 9, asset: XLM, units: 0n }]), [
        transfer(USDC, owner, 100n, POOL),
      ]),
    ],
    [
      'something after calling off a liquidation',
      entryFor(
        blendCall(POOL, owner, [
          repay,
          { type: 9, asset: USDC, units: 0n },
          { type: 4, asset: USDC, units: 1n },
        ]),
        [transfer(USDC, owner, 100n, POOL)],
      ),
    ],
    [
      'a second payment',
      entryFor(onBlend, [transfer(USDC, owner, 100n, POOL), transfer(XLM, owner, 1n, POOL)]),
    ],
    ['a payment of another amount', entryFor(onBlend, [transfer(USDC, owner, 101n, POOL)])],
    ['a payment in another asset', entryFor(onXoxno, [transfer(XLM, owner, 100n, vaults.testnet)])],
    ['a payment on Blend to a thief', entryFor(onBlend, [transfer(USDC, owner, 100n, thief)])],
    ['a payment on XOXNO to a thief', entryFor(onXoxno, [transfer(USDC, owner, 100n, thief)])],
    ['no payment at all', entryFor(onBlend, [])],
    [
      'something else than a payment',
      entryFor(onBlend, [invoke({ ...onAsset(owner, POOL, 100n), method: 'approve' })]),
    ],
    ['another method of XOXNO', entryFor({ ...onXoxno, method: 'withdraw' })],
    ['another asset on XOXNO', entryFor(onXoxno, [transfer(XLM, owner, 100n, vaults.testnet)])],
    [
      'a repayment by somebody else',
      entryFor(xoxnoWith({ caller: address(thief) }), pays(vaults.testnet)),
    ],
    ['a hub without a number', entryFor(xoxnoWith({ hub: address(USDC) }), pays(vaults.testnet))],
    ['an asset without a name', entryFor(xoxnoWith({ asset: u32(1) }), pays(vaults.testnet))],
    ['an amount of another kind', entryFor(xoxnoWith({ units: u32(100) }), pays(vaults.testnet))],
    ['two repayments on XOXNO', entryFor(xoxnoWith({ more: 1 }), pays(vaults.testnet))],
    ['one more argument on XOXNO', entryFor(xoxnoWith({ rest: 1 }), pays(vaults.testnet))],
    ['both of those', entryFor(xoxnoWith({ more: 1, rest: 1 }), pays(vaults.testnet))],
    ['a loan of somebody else on Blend', entryFor(blendWith({ from: thief }), pays(POOL))],
    ['a payer who is somebody else', entryFor(blendWith({ spender: thief }), pays(POOL))],
    ['a request about nothing', entryFor(blendWith({ asset: u32(1) }), pays(POOL))],
    ['a request of another kind of amount', entryFor(blendWith({ units: u32(100) }), pays(POOL))],
    [
      'more requests and more arguments on Blend',
      entryFor(blendWith({ more: 2, rest: 1 }), pays(POOL)),
    ],
    ['one more argument on Blend', entryFor(blendWith({ rest: 1 }), pays(POOL))],
    ['a contract as the borrower', byContract],
    ['nobody’s signature', bySource],
    ['a new contract', creating],
    ['a payment that carries another one', nested],
    ['a new contract in place of the payment', instead],
    [
      'an account of nobody',
      entryFor({ ...onXoxno, args: [address(owner), u32(7), xoxnoAmounts(`hub2:${USDC}`, 1n)] }),
    ],
    ['anything else', 'AAAA'],
  ];
  test.each(cases)('%s', (_, entry) => {
    expect(() => termsOf(entry)).toThrow(NetError);
  });

  test.each(['', 'safer-net-1.1_05', 'safer-net-2.1_05.AAAA', 'safer-net-1.x.AAAA'])(
    'the text %p',
    (text) => {
      expect(() => netFromText(text)).toThrow(NetError);
    },
  );
});

describe('a repayment with the collateral of the loan', () => {
  const market = `hub2:${USDC}`;
  const xoxno = offsetXoxno('7', owner, market, 100n);
  const blend = offsetBlend(POOL, owner, USDC, 100n);
  const args = xoxno.args ?? [];
  const without = (at: number, value: xdr.ScVal) => ({
    ...xoxno,
    args: args.map((given, index) => (index === at ? value : given)),
  });
  const onBlendWith = (...requests: Parameters<typeof blendCall>[2]) => ({
    ...blendCall(POOL, owner, requests),
    method: 'submit_with_allowance',
  });
  const take = { type: 3, asset: USDC, units: 100n };

  test('is read as one, and takes nothing from the wallet', async () => {
    const shared = { owner, asset: USDC, units: 100n, from: 'loan', stopsAuction: false };
    expect(termsOf(entryFor(xoxno, []))).toMatchObject({ ...shared, market });
    expect(termsOf(entryFor(blend, []))).toMatchObject({ ...shared, market: USDC });
    const stops = offsetBlend(POOL, owner, USDC, 100n, [{ type: 9, asset: USDC, units: 0n }]);
    expect(termsOf(entryFor(stops, [])).stopsAuction).toBe(true);
    expect(termsOf(entryFor(onBlend)).from).toBe('wallet');

    const never = () => Promise.reject(new Error('nothing to read'));
    const loan = { protocol: 'xoxno', account: '7' } as const;
    const payment = { kind: 'offset', loan, owner, market, units: 100n } as const;
    expect(await callFor(never, payment)).toEqual(xoxno);
    const there = { ...payment, loan: { protocol: 'blend', pool: POOL }, market: USDC } as const;
    expect(await callFor(never, there)).toEqual(blend);
  });

  const other = args[4] ?? u32(0);
  const cases: [string, string][] = [
    ['a payment from the wallet as well', entryFor(blend, pays(POOL))],
    ['the same on XOXNO', entryFor(xoxno, pays(vaults.testnet))],
    ['more taken out than repaid', entryFor(onBlendWith(repay, { ...take, units: 101n }), [])],
    ['another asset taken out', entryFor(onBlendWith(repay, { ...take, asset: XLM }), [])],
    ['a loan in place of a withdrawal', entryFor(onBlendWith(repay, { ...take, type: 4 }), [])],
    ['something after both', entryFor(onBlendWith(repay, take, take), [])],
    ['a sale in an exchange', entryFor(without(5, xdr.ScVal.scvBytes(new Uint8Array([1]))), [])],
    ['no word about an exchange', entryFor(without(5, u32(0)), [])],
    ['the debt of another hub', entryFor(offsetsHub(u32(1)), [])],
    ['collateral of another kind', entryFor(without(2, u32(0)), [])],
    ['a debt of no kind', entryFor(without(4, encode.nothing), [])],
    ['a last word that says yes', entryFor(without(6, xdr.ScVal.scvBool(true)), [])],
    ['one more argument', entryFor({ ...xoxno, args: [...args, other] }, [])],
    ['a loan of somebody else', entryFor(without(0, address(thief)), [])],
    ['an account of no kind', entryFor(without(1, u32(7)), [])],
    ['an amount of another kind', entryFor(without(3, u32(100)), [])],
    ['a hub without a number, twice', entryFor(twice(address(USDC), address(USDC)), [])],
    ['an asset without a name, twice', entryFor(twice(u32(2), u32(1)), [])],
    ['an asset without a name on Blend', entryFor(both({ address: u32(1) }), [])],
    ['an amount of another kind on Blend', entryFor(both({ amount: u32(100) }), [])],
  ];
  /** The same wrong thing on both sides, so that comparing them finds nothing. */
  function twice(hub: xdr.ScVal, asset: xdr.ScVal) {
    const key = encode.struct({ hub_id: hub, asset });
    return {
      ...xoxno,
      args: args.map((given, index) => (index === 2 || index === 4 ? key : given)),
    };
  }
  function both(wrong: Partial<Record<'address' | 'amount', xdr.ScVal>>) {
    const request = (type: number) =>
      encode.struct({
        address: address(USDC),
        amount: encode.i128(100n),
        request_type: u32(type),
        ...wrong,
      });
    const people = (blend.args ?? []).slice(0, 3);
    return { ...blend, args: [...people, vec([request(5), request(3)])] };
  }
  function offsetsHub(hub: xdr.ScVal) {
    return without(4, encode.struct({ hub_id: hub, asset: address(USDC) }));
  }
  test.each(cases)('is refused with %s', (_, entry) => {
    expect(() => termsOf(entry)).toThrow(NetError);
  });
});

test('a cancellation moves nothing, and does nothing else', () => {
  const cancels = (inside: xdr.InvokeContractArgs[]) =>
    unsigned(owner, nothingFor(owner), inside).toXdr('base64');
  expect(nothingFor(owner).args.map((value): unknown => scValToNative(value))).toEqual([
    owner,
    owner,
    0n,
  ]);
  expect(isCancel(cancels([]))).toBe(true);
  expect(isCancel(cancels(pays(thief)))).toBe(false);
  expect(isCancel(entryFor(onBlend))).toBe(false);
  expect(isCancel(bySource)).toBe(false);
  expect(isCancel(creating)).toBe(false);
});

test('calls each request what Blend calls it', () => {
  // In `pool/src/pool/actions.rs` of blend-contracts-v2.
  expect(BLEND_REQUEST).toEqual({ add: 2, take: 3, borrow: 4, repay: 5, stopAuction: 9 });
});

test('adds collateral in the group of the account', async () => {
  const view = () => Promise.resolve({ spoke_id: 3 } as never);
  const payment = {
    kind: 'add',
    loan: { protocol: 'xoxno', account: '7' },
    owner,
    market: `hub1:${XLM}`,
    units: 5n,
  } as const;
  const { method, args } = await callFor(view, payment);
  expect([method, args?.[2]?.value]).toEqual(['supply', 3]);
  const none = await callFor(view, { ...payment, units: 0n }).catch(String);
  expect(none).toContain('nothing to pay');
  expect((await callFor(view, { ...payment, units: 1n })).method).toBe('supply');
  const nobody = () => Promise.reject(new ContractError({ contract: 'C', method: 'm' }, 1, 1, ''));
  const nowhere = await callFor(nobody, payment).catch(String);
  expect(nowhere).toContain('there is no account 7');
  const lost = callFor(view, { ...payment, kind: 'repay', market: XLM });
  expect(await lost.catch(String)).toContain('not a market of XOXNO');
});
