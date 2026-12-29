#!/usr/bin/env bun
/**
 * Measures the public Stellar RPC servers of mainnet with the calls that Safer makes.
 *
 *   bun run verify:rpc
 *
 * These servers are a favour to everybody, so it goes easy on them: it raises the rate step by step
 * for a few seconds each, and stops raising it at a server as soon as that one starts to refuse.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { pools } from '@akkuea/safer-blend';
import { healthFactor } from '@akkuea/safer-core';
import {
  connect,
  encode,
  networks,
  publicServers,
  RpcError,
  rpcTransport,
  withFallback,
  type Transport,
} from '@akkuea/safer-soroban';
import { controllers, positionTokens } from '@akkuea/safer-xoxno';
import { Account, Contract, TransactionBuilder, type xdr } from '@stellar/stellar-sdk';
import { createReader } from '../../web/src/server/reader.ts';

interface Subject {
  readonly name: string;
  readonly url: string;
  /** Calls to make in all, for a server that says how few it takes. */
  readonly most?: number;
}

/**
 * Those that Safer uses, and two more from developers.stellar.org/docs/data/apis/rpc/providers. That
 * page lists others whose address did not answer on 29 December 2026.
 */
const SERVERS: readonly Subject[] = [
  ...Object.values(publicServers),
  { name: 'OnFinality', url: 'https://stellar.api.onfinality.io/public' },
  // It says that it takes five calls a minute without a key.
  { name: 'Tatum', url: 'https://stellar-mainnet-soroban.gateway.tatum.io', most: 5 },
];

/** Calls a second. A loan needs about ten, so nothing would use much more than this. */
const RATES = [2, 4, 6, 8, 10, 15, 20, 25, 35, 50];
/** Seconds for each rate, and for the long run at the end. */
const STEP = 10;
const LONG = 60;
/** Milliseconds to wait for an answer. */
const PATIENCE = 10_000;
/** The share of refusals that ends the climb. */
const ENOUGH = 0.02;

const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const XLM = 'CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA';
const ORACLE = 'CCVTVW2CVA7JLH4ROQGP3CU4T3EXVCK66AZGSM4MUQPXAI4QHCZPOATS';
const [POOL] = pools.mainnet;
const nobody = encode.address(NOBODY);
const xlm = encode.address(XLM);

interface Question {
  readonly method: string;
  readonly params?: object;
}
const simulate = (contract: string, method: string, args: xdr.ScVal[] = []): Question => ({
  method: 'simulateTransaction',
  params: {
    transaction: new TransactionBuilder(new Account(NOBODY, '0'), {
      fee: '100',
      networkPassphrase: networks.mainnet.passphrase,
    })
      .addOperation(new Contract(contract).call(method, ...args))
      .setTimeout(0)
      .build()
      .toEnvelope()
      .toXdr('base64'),
  },
});
const controller = controllers.mainnet;
const market = encode.struct({ hub_id: encode.u32(1), asset: xlm });
const LATEST: Question = { method: 'getTransaction', params: { hash: '0'.repeat(64) } };
/** The calls of one lookup, in about the proportion that Safer makes them. */
const QUESTIONS: readonly Question[] = [
  LATEST,
  simulate(POOL, 'get_reserve', [xlm]),
  simulate(ORACLE, 'lastprice', [encode.variant('Stellar', xlm)]),
  simulate(controller, 'get_market_indexes_detailed', [encode.vec([market])]),
  simulate(POOL, 'get_positions', [nobody]),
  simulate(positionTokens.mainnet, 'balance', [nobody]),
  simulate(XLM, 'symbol'),
  simulate(controller, 'get_spoke', [encode.u32(1)]),
];

interface Answer {
  readonly kind: 'answered' | 'refused' | 'failed' | 'late';
  readonly took: number;
  readonly ledger: number;
  readonly why: string;
}

async function ask(url: string, { method, params }: Question): Promise<Answer> {
  const begin = performance.now();
  const done = (kind: Answer['kind'], why: string, ledger = 0): Answer => ({
    kind,
    why,
    ledger,
    took: performance.now() - begin,
  });
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, ...(params && { params }) }),
      signal: AbortSignal.timeout(PATIENCE),
    });
    const text = await response.text();
    const wait = response.headers.get('retry-after');
    const short = `${response.status} ${text.replace(/\s+/g, ' ').slice(0, 110)}${wait === null ? '' : `, wait ${wait} s`}`;
    if (response.status === 429) return done('refused', short);
    if (!response.ok) return done(response.status === 403 ? 'refused' : 'failed', short);
    const { result, error } = JSON.parse(text) as {
      result?: { latestLedger?: number; error?: string; protocolVersion?: number };
      error?: { code: number; message: string };
    };
    if (error)
      return done(/limit|too many|retry/i.test(error.message) ? 'refused' : 'failed', short);
    if (!result?.latestLedger || result.error) return done('failed', short);
    return done('answered', '', result.latestLedger);
  } catch (error) {
    const isLate = error instanceof Error && error.name === 'TimeoutError';
    return done(isLate ? 'late' : 'failed', String(error).slice(0, 110));
  }
}

/** Asks at a steady rate, whatever the answers take. */
async function hold(url: string, rate: number, seconds: number): Promise<Answer[]> {
  const asked: Promise<Answer>[] = [];
  const begin = performance.now();
  for (let index = 0; index < rate * seconds; index++) {
    const wait = begin + (index * 1000) / rate - performance.now();
    if (wait > 0) await sleep(wait);
    const question = QUESTIONS[index % QUESTIONS.length] ?? LATEST;
    asked.push(ask(url, question));
  }
  return Promise.all(asked);
}

const at = (list: readonly number[], share: number) =>
  Math.round([...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * share)] ?? 0);

function sum(name: string, what: string, answers: readonly Answer[]): number {
  const count = (kind: Answer['kind']) => answers.filter((answer) => answer.kind === kind).length;
  const good = answers.filter(({ kind }) => kind === 'answered');
  const took = good.map((answer) => answer.took);
  const back = good.filter(({ ledger }, index) => ledger < (good[index - 1]?.ledger ?? 0)).length;
  const why = [...new Set(answers.flatMap(({ why: text }) => (text ? [text] : [])))].slice(0, 3);
  console.log(
    `| ${name} | ${what} | ${answers.length} | ${count('answered')} | ${count('refused')} | ` +
      `${count('failed')} | ${count('late')} | ${at(took, 0.5)} | ${at(took, 0.95)} | ${back} | ${why.join(' / ')} |`,
  );
  return (answers.length - good.length) / answers.length;
}

async function measure({ name, url, most = Infinity }: Subject): Promise<void> {
  const alone: Answer[] = [];
  for (const question of QUESTIONS.slice(0, most)) alone.push(await ask(url, question));
  if (sum(name, 'one by one', alone) > 0.5 || most < Infinity) return;
  let best = 0;
  for (const rate of RATES) {
    await sleep(8_000);
    if (sum(name, `${rate}/s, ${STEP} s`, await hold(url, rate, STEP)) > ENOUGH) break;
    best = rate;
  }
  // Some limits are by the minute, and only show when it lasts.
  const steady = Math.min(10, Math.max(1, Math.floor(best * 0.8)));
  await sleep(60_000);
  sum(name, `${steady}/s, ${LONG} s`, await hold(url, steady, LONG));
}

/** Asks all of them at once which ledger is the latest, again and again. */
async function compareLedgers(): Promise<void> {
  const servers = SERVERS.filter(({ most }) => most === undefined);
  const behind = servers.map((): number[] => []);
  const rounds = 40;
  for (let round = 0; round < rounds; round++) {
    const seen = await Promise.all(servers.map(({ url }) => ask(url, LATEST)));
    const latest = Math.max(...seen.map(({ ledger }) => ledger));
    seen.forEach(({ kind, ledger }, index) => {
      if (kind === 'answered') behind[index]?.push(latest - ledger);
    });
    await sleep(1_300);
  }
  servers.forEach(({ name }, index) => {
    const list = behind[index] ?? [];
    const current = list.filter((late) => late === 0).length;
    console.log(
      `${name}: answered ${list.length} of ${rounds}, ${current} of them with the latest ledger, and never more than ${Math.max(0, ...list)} behind`,
    );
  });
}

/** Whether they say the same about the same ledger, which is what lets one take over from another. */
async function compareAnswers(): Promise<void> {
  const servers = Object.values(publicServers);
  const transports = servers.map(({ url, limits }) =>
    rpcTransport({ url, limits, networkPassphrase: networks.mainnet.passphrase }),
  );
  let [same, different, apart] = [0, 0, 0];
  for (let round = 0; round < 20; round++) {
    const seen = await Promise.all(
      transports.map((transport) =>
        transport.simulate({ contract: POOL, method: 'get_reserve', args: [xlm] }),
      ),
    );
    const byLedger = new Map<number, Set<string>>();
    for (const { ledger, value } of seen) {
      byLedger.set(ledger, (byLedger.get(ledger) ?? new Set()).add(value.toXdr('base64')));
    }
    if (byLedger.size > 1) apart++;
    if ([...byLedger.values()].every(({ size }) => size === 1)) same++;
    else different++;
    await sleep(1_700);
  }
  console.log(
    `The same question to all ${servers.length}, 20 times: ${same} times they agreed about each ledger, ${different} times not. ${apart} times they were not all at the same ledger.`,
  );
}

/** Reads real loans while the first server dies partway. XOXNO's own health factor is the judge. */
async function breakOff(): Promise<void> {
  const [first, ...others] = networks.mainnet.servers;
  for (const after of [0, 3, 9, 14]) {
    let asked = 0;
    const real = rpcTransport({ ...first, networkPassphrase: networks.mainnet.passphrase });
    const cut = <T>(answer: () => Promise<T>) =>
      ++asked > after ? Promise.reject(new RpcError('cut off')) : answer();
    const dying: Transport = {
      latestLedger: () => cut(() => real.latestLedger()),
      simulate: (call, signal) => cut(() => real.simulate(call, signal)),
    };
    const failed: string[] = [];
    const [next] = others;
    if (!next) throw new Error('there is no other server');
    const rest = connect({ passphrase: networks.mainnet.passphrase, servers: [next, ...others] });
    const transport = withFallback([dying, rest], { onFailure: () => failed.push(first.name) });
    const begin = performance.now();
    const { loans } = await createReader(transport, 'mainnet')({ kind: 'account', account: '1' });
    const took = ((performance.now() - begin) / 1000).toFixed(1);
    const [loan] = loans;
    const agrees = loan?.status === 'valued' && healthFactor(loan.position) === loan.reportedHealth;
    console.log(
      `${first.name} cut off after ${after} calls: ${loans.length} loan in ${took} s, health ${agrees ? 'equal to' : 'NOT equal to'} the contract's, ${failed.length} failure noticed`,
    );
  }
}

await compareAnswers();
await breakOff();
await compareLedgers();
await sleep(20_000);
console.log(
  '| Server | Load | Sent | Answered | Refused | Failed | Late | Median ms | 95% ms | Ledger went back | Said |',
);
await Promise.all(SERVERS.map(measure));
