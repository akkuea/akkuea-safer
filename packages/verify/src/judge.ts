#!/usr/bin/env bun
/**
 * Checks what the README says against Stellar itself, and prints a verdict for each claim with where to
 * look. It needs no account and no key: on testnet it opens its own with free test money.
 *
 *   bun run judge            all of it, in about five minutes
 *   bun run judge --quick    without the liquidation, in three or four
 *   bun run judge --testnet  without the loans of mainnet, which belong to somebody
 */
import { setTimeout as sleep } from 'node:timers/promises';
import {
  createTestnet,
  DAY,
  lookAfter,
  paymentsOf,
  readHealth,
  readLoan,
  termsOf,
  transfer,
  type LoanId,
  type SafetyNet,
} from '@akkuea/safer-actions';
import { checkLimit, readBlendState, readBlendPool, toLendingAccount } from '@akkuea/safer-blend';
import {
  formatWad,
  healthFactor,
  mulDiv,
  parseWad,
  rescale,
  WAD,
  type Position,
} from '@akkuea/safer-core';
import {
  anyLedger,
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
import { StrKey } from '@stellar/stellar-sdk';
import { rescueFromAuction, SlowInterest } from './auction.ts';
import { createBorrower } from './borrower.ts';
import { judgeBlend } from './comparison.ts';
import { helps, readinessOf } from './readiness.ts';
import { targets } from './targets.ts';

const quick = process.argv.includes('--quick');
const onlyTestnet = process.argv.includes('--testnet');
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
    if (error instanceof SlowInterest) {
      console.log(`SKIP  ${says}`);
      console.log(
        '      interest was too low today for a loan to fall. One that did: bun run evidence',
      );
      return;
    }
    failures++;
    console.log(`FAIL  ${says}\n      ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Runs one that reads mainnet, unless nobody wants that. */
const claimOnMainnet: typeof claim = async (says, check) => {
  if (!onlyTestnet) await claim(says, check);
};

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

const testnet = createTestnet();
/** Somebody else, with a connection and an account of their own. */
const stranger = createTestnet();

// It takes minutes, because interest does the work. So it goes on while the rest is checked.
const rescue = quick ? null : rescueFromAuction(createTestnet());
rescue?.catch(() => undefined);

if (!onlyTestnet) console.log('On mainnet, reading only\n');

await claimOnMainnet('Our health factor equals the one of XOXNO, in all 18 decimals', async () => {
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

await claimOnMainnet(
  'The contract on mainnet would take a real repayment from a real wallet',
  async () => {
    const view = anyLedger(mainnet);
    const loans: { account: bigint; position: Position; health: bigint }[] = [];
    for await (const { account, value } of mainnetLoans(mainnet)) {
      const { position } = value;
      loans.push({ account, position, health: healthFactor(position) ?? 0n });
      if (loans.length === 20) break;
    }
    // The one that needs it most comes first.
    const lowest = loans.toSorted((a, b) => (a.health < b.health ? -1 : 1));
    for (const { account, position, health } of lowest) {
      const owner = await view(
        {
          contract: positionTokens.mainnet,
          method: 'owner_of',
          args: [encode.u32(Number(account))],
        },
        decode.address,
      );
      const loan = { protocol: 'xoxno', account: account.toString() } as const;
      const { repay } = await readinessOf(
        mainnet,
        { loan, owner, position },
        targets.mainnet.lumens,
      );
      if (repay && helps(repay) && repay.worth >= WAD) {
        const { lift } = repay;
        const higher = health + mulDiv(health, lift ?? 0n, WAD, 'down');
        const then =
          lift === null
            ? 'and could pay all of it'
            : `and would bring it to ${formatWad(higher, 2)}`;
        return [
          // Which loan it is stays out of what this prints, because it is somebody's.
          `a loan with a health of ${formatWad(health, 2)}: its wallet holds some of what it owes, ${then}`,
          'a simulation: nothing was signed or sent',
        ];
      }
    }
    throw new Error(`no wallet of ${loans.length} loans holds enough of what it owes`);
  },
);

await claimOnMainnet('A loan is still read when the first server dies halfway', async () => {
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

const LIMIT = parseWad('1.20');
const FOUR = 4;

/** The same authorization with other bytes in it, as a thief would write it. */
function forge(entry: string, from: string, to: string): string {
  const bytes = Buffer.from(entry, 'base64').toString('hex');
  insist(from.length === to.length && bytes.includes(from), 'there was nothing to change');
  return Buffer.from(bytes.replaceAll(from, to), 'hex').toString('base64');
}
const number64 = (units: bigint) => units.toString(16).padStart(16, '0');
const bytesOf = (address: string) =>
  Buffer.from(StrKey.decodeEd25519PublicKey(address)).toString('hex');

async function checkProtocol(protocol: LoanId['protocol'], name: string): Promise<void> {
  const borrower = createBorrower(testnet);
  const twin = createBorrower(createTestnet());
  const healthOf = (loan: LoanId, owner: string) => readHealth(testnet.reads, loan, owner);
  const say = (health: bigint | null) => (health === null ? 'none' : formatWad(health, FOUR));

  let loans: { mine: LoanId; other: LoanId } | undefined;
  await claim(`Safer opens a loan on ${name}, through its own contract`, async () => {
    const [mine, other] = await Promise.all([borrower.open(protocol), twin.open(protocol)]);
    const health = await healthOf(mine.loan, borrower.owner);
    insist(health !== null && health > LIMIT, `health is ${say(health)}`);
    loans = { mine: mine.loan, other: other.loan };
    return [`health ${say(health)}`, explorer(mine.hash), 'and another one just like it'];
  });
  if (!loans) return;
  const { mine: loan, other } = loans;

  if (loan.protocol === 'blend') {
    await claim('Blend lends exactly what we predict, and refuses one unit more', async () => {
      const pool = await readBlendPool(anyLedger(testnet.reads), loan.pool);
      const { ledger, value } = await snapshot(testnet.reads, async (view, at) => {
        const state = await readBlendState(view, at, pool, borrower.owner);
        const account = toLendingAccount(state);
        const health = healthFactor(account.position) ?? 0n;
        const limit = await checkLimit(view, loan.pool, borrower.owner, state);
        return { account, health, limit };
      });
      const verdict = judgeBlend({ group: '', ledger, ...value });
      insist(verdict === 'match', `the comparison is ${verdict}`);
      const { limit } = value;
      insist(limit !== null, 'there was nothing to ask');
      return [`${limit.action} ${limit.limit} units, at ledger ${ledger.sequence}`];
    });
  }

  const { account: opened } = await readLoan(testnet.reads, loan, borrower.owner);
  /** A quarter of the debt, in dollars with 7 decimals. */
  const units = rescale((opened.position.debt[0]?.amount ?? 0n) / 4n, 18, 7, 'down');
  const quarter = `${formatWad(rescale(units, 7, 18, 'down'), 2)} test dollars`;

  let net: SafetyNet | undefined;
  await claim('A repayment signed in advance waits while the loan is healthy', async () => {
    net = await borrower.signAhead(loan, units, { limit: LIMIT, ledgers: 7 * DAY });
    const { state } = await lookAfter(testnet, net);
    insist(state === 'waiting', `it is ${state}`);
    return [
      `it repays ${quarter}, a quarter of the debt, when health is below ${say(LIMIT)}, and lasts 7 days`,
    ];
  });
  if (!net) return;
  const signed = net;

  await claim('A copy with anything changed is worth nothing', async () => {
    const copies: readonly (readonly [string, string])[] = [
      ['another amount', forge(signed.entry, number64(units), number64(units + 1n))],
      [
        'somebody else as the borrower',
        forge(signed.entry, bytesOf(borrower.owner), bytesOf(twin.owner)),
      ],
      ...(loan.protocol === 'xoxno' && other.protocol === 'xoxno'
        ? ([
            [
              'another loan',
              forge(
                signed.entry,
                `00000005${number64(BigInt(loan.account))}`,
                `00000005${number64(BigInt(other.account))}`,
              ),
            ],
          ] as const)
        : []),
    ];
    for (const [what, copy] of copies) {
      termsOf(copy);
      const answer = await testnet.rehearse(copy);
      insist(answer === 'forged', `a copy with ${what} is ${answer}`);
    }
    // The same signature again, on calls that a thief would rather make.
    const tries = await testnet.misuse(signed.entry);
    for (const { what, said } of tries) {
      const isRefused = said?.includes('Error(Auth, InvalidAction)') === true;
      insist(isRefused === (what !== 'as signed'), `${what}: ${said ?? 'Stellar would take it'}`);
    }
    return [
      `Stellar refuses the signature on ${copies.map(([what]) => what).join(', on ')}`,
      'and on a payment to a thief, on a withdrawal of the collateral, and on twice the amount',
    ];
  });

  await claim('One that expired is worth nothing', async () => {
    const short = await borrower.signAhead(loan, units, { limit: LIMIT, ledgers: 2 });
    for (let attempt = 0; attempt < 20; attempt++) {
      const answer = await testnet.rehearse(short.entry);
      if (answer === 'expired') return ['signed for 2 ledgers, about 10 seconds'];
      await sleep(2_000);
    }
    throw new Error('it still works');
  });

  await claim('Health really falls: the borrower takes collateral out', async () => {
    const falls = await Promise.all([borrower.fall(loan), twin.fall(other)]);
    const [mine, theirs] = await Promise.all([
      healthOf(loan, borrower.owner),
      healthOf(other, twin.owner),
    ]);
    insist(mine !== null && mine < LIMIT && theirs !== null && theirs < LIMIT, 'it did not fall');
    return [
      `to ${say(mine)}, and the other loan to ${say(theirs)}. Nobody can move a price on testnet`,
      ...falls.map(({ hash }) => explorer(hash)),
    ];
  });
  await claim('Two watchers send it at once, and the loan is repaid once', async () => {
    const looks = await Promise.allSettled([
      lookAfter(testnet, signed),
      lookAfter(stranger, signed),
    ]);
    const sent = looks.flatMap((look) =>
      look.status === 'fulfilled' && look.value.state === 'sent' ? [look.value] : [],
    );
    const [first] = sent;
    insist(first !== undefined && sent.length === 1, `it was sent ${sent.length} times`);
    // The one who sent it may have looked before the other's was in a ledger. So look again.
    const after = await healthOf(loan, borrower.owner);
    insist(after !== null && after > LIMIT, `health is ${say(after)}`);
    return [
      `health went from ${say(first.health)} to ${say(after)}, without the borrower. Each watcher has an account of its own`,
      explorer(first.receipt.hash),
    ];
  });

  await claim('The other loan, which nobody looked after, is still down there', async () => {
    const health = await healthOf(other, twin.owner);
    insist(health !== null && health < LIMIT, `health is ${say(health)}`);
    return [`health ${say(health)}`];
  });

  await claim('Nobody can use it again', async () => {
    const again = await testnet.rehearse(signed.entry);
    insist(again === 'used', `sending it again is ${again}`);
    return ['Stellar refuses it the second time'];
  });

  await claim('Its owner can cancel one, and then nobody can send it', async () => {
    const another = await borrower.signAhead(loan, units / 10n, { limit: LIMIT, ledgers: DAY });
    const before = await testnet.rehearse(another.entry);
    insist(before === 'works', `before, it ${before}`);
    const { hash } = await borrower.cancel(another);
    const after = await testnet.rehearse(another.entry);
    insist(after === 'used', `after, it is ${after}`);
    return [explorer(hash)];
  });

  await claim(
    'If the wallet holds less by then, the smaller amount that was signed goes',
    async () => {
      const { account } = await readLoan(testnet.reads, loan, borrower.owner);
      const debt = account.position.debt[0];
      insist(debt !== undefined, 'nothing is owed');
      const asset = debt.market.replace(/^hub\d+:/, '');
      const held = await anyLedger(testnet.reads)(
        { contract: asset, method: 'balance', args: [encode.address(borrower.owner)] },
        decode.i128,
      );
      // It signs all that it holds and a quarter of that, and then gives half away. The limit is so high
      // that it is time at once.
      const both = await borrower.signAhead(loan, held, {
        limit: 10n * WAD,
        ledgers: DAY,
        smaller: [held / 4n],
      });
      await borrower.act(transfer(asset, borrower.owner, twin.owner, held / 2n));
      const look = await lookAfter(stranger, both);
      insist(look.state === 'sent', `it is ${look.state}`);
      insist(look.units === held / 4n, `it paid ${look.units}`);
      for (const { entry } of paymentsOf(both)) {
        const again = await testnet.rehearse(entry);
        insist(again === 'used', `one of them still ${again}`);
      }
      const inDollars = (paid: bigint) => formatWad(rescale(paid, 7, 18, 'down'), 2);
      return [
        `the borrower signed ${inDollars(held)} and ${inDollars(held / 4n)} with one number, and then spent half of the money`,
        `the smaller one went, and now Stellar refuses both: ${explorer(look.receipt.hash)}`,
      ];
    },
  );

  // So that the test markets can lend to whoever comes next.
  await Promise.all([borrower.settle(loan), twin.settle(other)]).catch(() => undefined);
}

await checkProtocol('xoxno', 'XOXNO');
await checkProtocol('blend', 'Blend v2.1');

if (rescue) {
  console.log(
    '\nWhen a liquidation has already begun, on Blend. Waiting for interest, some minutes\n',
  );
  await claim(
    'A second signature with the same number calls off the liquidation and repays',
    async () => {
      const { borrowed, waited, auction, before, after, rescue: sent } = await rescue;
      return [
        `it borrowed the most that Blend lends: ${explorer(borrowed)}`,
        `interest alone brought health to ${formatWad(before, 6)} in ${Math.round(waited / 1000)} s`,
        `somebody opened its liquidation: ${explorer(auction)}`,
        `somebody else sent the net, and health is ${after === null ? 'none' : formatWad(after, FOUR)}: ${explorer(sent)}`,
      ];
    },
  );
}

const took = Math.round((performance.now() - begin) / 1000);
console.log(`\n${failures === 0 ? 'Every claim holds' : `${failures} claims fail`}, in ${took} s`);
process.exitCode = failures === 0 ? 0 : 1;
