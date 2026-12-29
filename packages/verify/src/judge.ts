#!/usr/bin/env bun
/**
 * Checks what the README says against Stellar itself, and prints a verdict for each claim with where to
 * look. It needs no account and no key: on testnet it opens its own with free test money.
 *
 *   bun run judge
 */
import {
  callFor,
  createTestnet,
  DAY,
  lookAfter,
  netFromText,
  netToText,
  nextPracticeStep,
  readLoan,
  signNet,
  signTransaction,
  termsOf,
  type LoanId,
  type SafetyNet,
} from '@akkuea/safer-actions';
import { checkLimit, readBlendState, readBlendPool, toLendingAccount } from '@akkuea/safer-blend';
import { formatWad, healthFactor, parseWad, WAD } from '@akkuea/safer-core';
import {
  anyLedger,
  ContractError,
  decode,
  encode,
  connect,
  networks,
  RpcError,
  snapshot,
  withFallback,
  type Transport,
} from '@akkuea/safer-soroban';
import { controllers, positionTokens, readXoxnoAccount } from '@akkuea/safer-xoxno';
import { Keypair } from '@stellar/stellar-sdk';
import { judgeBlend } from './comparison.ts';

const begin = performance.now();
let failures = 0;
const explorer = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;

/** Runs one check. It passes when it returns what it saw, and fails when it throws. */
async function claim(says: string, check: () => Promise<readonly string[]>): Promise<void> {
  try {
    const evidence = await check();
    console.log(`PASS  ${says}`);
    for (const line of evidence) console.log(`      ${line}`);
  } catch (error) {
    failures++;
    console.log(`FAIL  ${says}\n      ${error instanceof Error ? error.message : String(error)}`);
  }
}

function insist(holds: boolean, otherwise: string): asserts holds {
  if (!holds) throw new Error(otherwise);
}

const mainnet = connect(networks.mainnet);

/** Accounts on XOXNO with debt, by number, until there are enough. */
async function* mainnetLoans(reads: Transport) {
  for (let account = 1n; account < 200n; account++) {
    const read = snapshot(reads, (view) =>
      readXoxnoAccount(view, { controller: controllers.mainnet, account }),
    );
    // One with nothing in it, or with an asset that has no price now, is no use here.
    const result = await read.catch(() => null);
    if (result && healthFactor(result.value.position) !== null) yield { account, ...result };
  }
}

console.log('On mainnet, reading only\n');

await claim('Our health factor equals the one of XOXNO, in all 18 decimals', async () => {
  const seen: string[] = [];
  for await (const { account, ledger, value } of mainnetLoans(mainnet)) {
    const ours = formatWad(healthFactor(value.position) ?? 0n, 18);
    const theirs = formatWad(value.reportedHealth ?? 0n, 18);
    insist(ours === theirs, `account ${account}: we say ${ours} and the contract says ${theirs}`);
    seen.push(`account ${account} at ledger ${ledger.sequence}: ${ours}`);
    if (seen.length === 5) break;
  }
  insist(seen.length === 5, `found only ${seen.length} loans`);
  return seen;
});

await claim('The contract on mainnet would take a repayment of a real loan', async () => {
  const view = anyLedger(mainnet);
  let tried = 0;
  for await (const { account, value } of mainnetLoans(mainnet)) {
    const [debt] = value.position.debt;
    if (!debt) continue;
    const owner = await view(
      {
        contract: positionTokens.mainnet,
        method: 'owner_of',
        args: [encode.u32(Number(account))],
      },
      decode.address,
    );
    const call = await callFor(
      view,
      {
        kind: 'repay',
        loan: { protocol: 'xoxno', account: account.toString() },
        owner,
        market: debt.market,
        units: 100_000n,
      },
      'mainnet',
    );
    const ledger = await mainnet.simulate(call).then(
      (seen) => seen.ledger,
      (error: unknown) => {
        // A wallet without that token cannot repay with it.
        if (error instanceof ContractError) return null;
        throw error;
      },
    );
    if (ledger !== null) {
      return [
        `account ${account}, 0.01 of its debt, at ledger ${ledger}. A simulation: nothing sent`,
      ];
    }
    insist(++tried < 15, 'no wallet of 15 loans holds what it owes');
  }
  throw new Error('no loan was read');
});

await claim('A loan is still read when the first server dies halfway', async () => {
  const [first, ...others] = networks.mainnet.servers;
  const [second, ...rest] = others;
  insist(second !== undefined, 'there is only one server');
  const { passphrase } = networks.mainnet;
  const alive = connect({ passphrase, servers: [first] });
  let calls = 0;
  const cut = <T>(ask: () => Promise<T>) =>
    ++calls > 2 ? Promise.reject(new RpcError('cut off')) : ask();
  const dying: Transport = {
    latestLedger: () => cut(() => alive.latestLedger()),
    simulate: (call, signal) => cut(() => alive.simulate(call, signal)),
  };
  let noticed = 0;
  const both = withFallback([dying, connect({ passphrase, servers: [second, ...rest] })], {
    onFailure: () => noticed++,
  });
  for await (const { account, value } of mainnetLoans(both)) {
    insist(healthFactor(value.position) === value.reportedHealth, 'the figures do not match');
    insist(noticed > 0, 'the first server never failed');
    return [`${first.name} cut off after 2 calls, and ${second.name} finished account ${account}`];
  }
  throw new Error('no loan was read');
});

console.log('\nOn testnet, with free test money\n');

const testnet = createTestnet();

/** Opens a loan the way the web app does, signing each step with a key made here. */
async function openLoan(protocol: LoanId['protocol'], borrower: Keypair) {
  const owner = borrower.publicKey();
  const hashes: string[] = [];
  for (let step = 0; step < 8; step++) {
    const next = await nextPracticeStep(testnet.reads, protocol, owner);
    if (next.step === 'done') return { loan: next.loan, hashes };
    if (next.step === 'fund') {
      await testnet.fund(owner);
      continue;
    }
    const { xdr, payload } = await testnet.prepare(owner, 'call' in next ? next.call : next);
    const { hash } = await testnet.submit(signTransaction(xdr, owner, sign(borrower, payload)));
    if (next.step === 'borrow') hashes.push(hash);
  }
  throw new Error('the loan did not open');
}

/** 100 dollars of testnet. */
const UNITS = 100n * 10n ** 7n;

/** The same authorization with another amount, as a thief would write it. */
function replaceUnits(entry: string, from: bigint, to: bigint): string {
  const hex = (units: bigint) => units.toString(16).padStart(16, '0');
  const bytes = Buffer.from(entry, 'base64').toString('hex').replaceAll(hex(from), hex(to));
  return Buffer.from(bytes, 'hex').toString('base64');
}

const sign = (key: Keypair, payload: string) =>
  Buffer.from(key.sign(Buffer.from(payload, 'base64'))).toString('base64');

async function checkProtocol(protocol: LoanId['protocol'], name: string): Promise<void> {
  const borrower = Keypair.random();
  const owner = borrower.publicKey();
  let opened: { loan: LoanId; hashes: string[] } | undefined;
  await claim(`Safer opens a loan on ${name}, through its own contract`, async () => {
    opened = await openLoan(protocol, borrower);
    const { account } = await readLoan(testnet.reads, opened.loan, owner);
    const health = healthFactor(account.position);
    insist(health !== null && health > WAD, 'there is no healthy loan');
    return [`health ${formatWad(health, 4)}`, ...opened.hashes.map(explorer)];
  });
  if (!opened) return;
  const { loan } = opened;

  if (loan.protocol === 'blend') {
    await claim('Blend lends exactly what we predict, and refuses one unit more', async () => {
      const pool = await readBlendPool(anyLedger(testnet.reads), loan.pool);
      const { ledger, value } = await snapshot(testnet.reads, async (view, at) => {
        const state = await readBlendState(view, at, pool, owner);
        const account = toLendingAccount(state);
        const health = healthFactor(account.position) ?? 0n;
        return { account, health, limit: await checkLimit(view, loan.pool, owner, state) };
      });
      const verdict = judgeBlend({ group: '', ledger, ...value });
      insist(verdict === 'match', `the comparison is ${verdict}`);
      const { limit } = value;
      insist(limit !== null, 'there was nothing to ask');
      return [`${limit.action} ${limit.limit} units, at ledger ${ledger.sequence}`];
    });
  }

  let net: SafetyNet | undefined;
  await claim('A repayment signed in advance waits while the loan is healthy', async () => {
    const { account } = await readLoan(testnet.reads, loan, owner);
    const [debt] = account.position.debt;
    insist(debt !== undefined, 'nothing is owed');
    const payment = { kind: 'repay', loan, owner, market: debt.market, units: UNITS } as const;
    const call = await callFor(anyLedger(testnet.reads), payment);
    const unsigned = await testnet.prepareNet(owner, call, 7 * DAY);
    const entry = await signNet(unsigned, sign(borrower, unsigned.payload));
    // It goes through its text, as when somebody else is to watch the loan.
    net = netFromText(netToText({ limit: parseWad('1.05'), entry }));
    const { state } = await lookAfter(testnet, net);
    insist(state === 'waiting', `it is ${state}`);
    return ['it pays 100 test dollars when health is below 1.05, and lasts 7 days'];
  });
  if (!net) return;
  const { entry } = net;

  await claim('Nobody can change what it pays', async () => {
    const larger = replaceUnits(entry, UNITS, UNITS + 1n);
    insist(termsOf(larger).units === UNITS + 1n, 'the copy was not changed');
    const answer = await testnet.rehearse(larger);
    insist(answer === 'refused', `a copy that pays one unit more is ${answer}`);
    return ['Stellar refuses a copy that pays one unit more'];
  });

  await claim(
    'Anyone can send it when the time comes, and all it does is repay the loan',
    async () => {
      const look = await lookAfter(testnet, { entry, limit: parseWad('2') });
      insist(look.state === 'sent', `it is ${look.state}`);
      insist(look.after === null || look.after > look.health, 'the loan is no healthier');
      return [
        `health went from ${formatWad(look.health, 4)} to ${formatWad(look.after ?? 0n, 4)}`,
        `${explorer(look.receipt.hash)} (sent and paid for by an account that is not the borrower's)`,
      ];
    },
  );

  await claim('Its owner can cancel one, and then nobody can send it', async () => {
    const { account } = await readLoan(testnet.reads, loan, owner);
    const [debt] = account.position.debt;
    insist(debt !== undefined, 'nothing is owed');
    const payment = { kind: 'repay', loan, owner, market: debt.market, units: 10n ** 7n } as const;
    const call = await callFor(anyLedger(testnet.reads), payment);
    const unsigned = await testnet.prepareNet(owner, call, DAY);
    const other = await signNet(unsigned, sign(borrower, unsigned.payload));
    const before = await testnet.rehearse(other);
    insist(before === 'works', `before, it ${before}`);
    const cancel = testnet.prepareCancel(other);
    const { hash } = await testnet.sendCancel(
      await signNet(cancel, sign(borrower, cancel.payload)),
    );
    const after = await testnet.rehearse(other);
    insist(after === 'used', `after, it is ${after}`);
    return [explorer(hash)];
  });

  await claim('Nobody can use it again', async () => {
    const again = await testnet.rehearse(entry);
    insist(again === 'used', `sending it again is ${again}`);
    return ['Stellar refuses it the second time'];
  });
}

await checkProtocol('xoxno', 'XOXNO');
await checkProtocol('blend', 'Blend v2.1');

const took = Math.round((performance.now() - begin) / 1000);
console.log(`\n${failures === 0 ? 'Every claim holds' : `${failures} claims fail`}, in ${took} s`);
process.exitCode = failures === 0 ? 0 : 1;
