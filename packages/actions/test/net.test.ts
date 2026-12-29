import { describe, expect, test } from 'bun:test';
import { pools } from '@akkuea/safer-blend';
import { encode, type ContractCall } from '@akkuea/safer-soroban';
import { controllers, vaults } from '@akkuea/safer-xoxno';
import { Address, Keypair, xdr } from '@stellar/stellar-sdk';
import { callFor, NetError, netFromText, termsOf } from '../src/index.ts';
import { blendCall, xoxnoAmounts } from '../src/payment.ts';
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
  const lost = callFor(view, { ...payment, kind: 'repay', market: XLM });
  expect(await lost.catch(String)).toContain('not a market of XOXNO');
});
