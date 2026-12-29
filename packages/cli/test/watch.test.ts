import { expect, test } from 'bun:test';
import { netToText, SendError, type Rehearsal, type Testnet } from '@akkuea/safer-actions';
import { parseWad } from '@akkuea/safer-core';
import { encode } from '@akkuea/safer-soroban';
import { controllers } from '@akkuea/safer-xoxno';
import { Address, xdr } from '@stellar/stellar-sdk';
import { unsigned } from '../../actions/test/fake.ts';
import { network } from '../../actions/test/network.ts';
import { xoxnoAmounts } from '../../actions/src/payment.ts';
import { watch } from '../src/watch.ts';

const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const USDC = 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const entry = unsigned(
  NOBODY,
  new xdr.InvokeContractArgs({
    contractAddress: new Address(controllers.testnet).toScAddress(),
    functionName: 'repay',
    args: [encode.address(NOBODY), encode.u64(127n), xoxnoAmounts(`hub1:${USDC}`, 100_0000000n)],
  }),
).toXdr('base64');

/** Watches a recorded loan with a health of 1.1203, while a net goes through these states. */
async function watching(limit: string, ...states: (Rehearsal | Error)[]) {
  const said: string[] = [];
  const testnet: Pick<Testnet, 'reads' | 'rehearse' | 'sendNet'> = {
    reads: network({ owes: true }),
    rehearse: () => {
      const state = states.shift() ?? 'used';
      return state instanceof Error ? Promise.reject(state) : Promise.resolve(state);
    },
    sendNet: () => Promise.resolve({ hash: 'abc', ledger: 2, value: null, terms: {} as never }),
  };
  const text = netToText({ limit: parseWad(limit), entry });
  const end = await watch(testnet, text, { every: 1, say: (line) => said.push(line) });
  return { said, end };
}

test('says what it watches, and goes on until there is nothing left', async () => {
  const { said, end } = await watching(
    '1.1',
    'works',
    'short',
    new SendError('it is down'),
    'expired',
  );
  expect(said).toEqual([
    'Watching XOXNO account 127 on testnet. It repays 100.00 when health is below 1.10, until ledger 0.',
    'Health 1.1203',
    "Health 1.1203, but the borrower's wallet does not hold enough to pay it",
    'Could not look: it is down',
  ]);
  expect(end).toEqual({
    ok: false,
    text: 'This safety net has expired. The borrower can sign another.\n',
  });
});

test('repays when health falls below the limit', async () => {
  const { said, end } = await watching('1.13', 'works');
  expect(said).toHaveLength(1);
  expect(end).toEqual({
    ok: true,
    text: 'Repaid. Health went from 1.1203 to 1.1203.\nhttps://stellar.expert/explorer/testnet/tx/abc\n',
  });
});

test('does not take something else for a safety net', async () => {
  const say = () => undefined;
  expect(await watch({} as Testnet, 'hello', { every: 1, say }).catch(String)).toContain(
    'not a safety net',
  );
});

test('looks a single time when something else repeats it', async () => {
  const reads = network({ owes: true });
  const text = netToText({ limit: parseWad('1.1'), entry });
  const look = (rehearse: Testnet['rehearse']) =>
    watch({ reads, rehearse } as Testnet, text, { every: 1, once: true, say: () => undefined });
  expect(await look(() => Promise.resolve('works'))).toEqual({ ok: true, text: 'Health 1.1203\n' });
  // Whatever repeats it has to hear that nothing protects the loan.
  expect((await look(() => Promise.resolve('short'))).ok).toBe(false);
  expect((await look(() => Promise.resolve('auction'))).text).toContain('liquidation has begun');
  expect((await look(() => Promise.resolve('expired'))).ok).toBe(false);
  expect((await look(() => Promise.resolve('used'))).ok).toBe(true);
  expect(await look(() => Promise.reject(new Error('down'))).catch(String)).toContain('down');
});
