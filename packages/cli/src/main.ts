#!/usr/bin/env bun
import { parseArgs } from 'node:util';
import { createTestnet } from '@akkuea/safer-actions';
import { pools, readBlendAccount } from '@akkuea/safer-blend';
import { parseWad, type LendingAccount } from '@akkuea/safer-core';
import {
  connect,
  networks,
  readTokenNames,
  rpcTransport,
  snapshot,
  type LedgerInfo,
  type View,
} from '@akkuea/safer-soroban';
import { controllers, readXoxnoAccount } from '@akkuea/safer-xoxno';
import { renderReport } from './report.ts';
import { tellAt } from './alerts.ts';
import { watch } from './watch.ts';

const usage = `Shows how close a lending position is to liquidation, and looks after a loan on testnet.

  safer xoxno <account number>
  safer blend <address>
  safer watch <safety net>    sends a signed repayment when health falls below its limit

Options
  --network <name>   testnet (default) or mainnet
  --rpc <url>        Stellar RPC server, public ones by default
  --pool <address>   Blend pool, when it is not the default one
  --target <health>  health to suggest a way back to, 1.5 by default
  --every <seconds>  how often to look at a loan, 15 by default
  --once             look a single time, for something else to repeat. Fails if the net would not work
  --warn <health>    tell you when health is below this. By default, a twentieth above the limit

SAFER_ALERTS, a variable of the environment, is where to tell you: an address of ntfy, Telegram, Discord
or Slack. It is a secret, so it is not an option. https://akkuea.mintlify.site/watching#alerts
`;

class UsageError extends Error {}

type Reader = (view: View, ledger: LedgerInfo) => Promise<LendingAccount>;

function chooseReader(
  protocol: string | undefined,
  id: string | undefined,
  network: keyof typeof networks,
  pool: string = pools[network][0],
): { title: string; read: Reader } {
  if (protocol === undefined || id === undefined) {
    throw new UsageError('say which position to read');
  }
  switch (protocol) {
    case 'xoxno': {
      if (!/^\d+$/.test(id)) throw new UsageError(`not an account number: ${id}`);
      const target = { controller: controllers[network], account: BigInt(id) };
      return {
        title: `XOXNO account ${id} on ${network}`,
        read: (view) => readXoxnoAccount(view, target),
      };
    }
    case 'blend':
      return {
        title: `Blend position of ${id} on ${network}`,
        read: (view, ledger) => readBlendAccount(view, ledger, { pool, user: id }),
      };
    default:
      throw new UsageError(`unknown protocol: ${protocol}`);
  }
}

async function run(argv: string[]): Promise<string> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      network: { type: 'string', default: 'testnet' },
      pool: { type: 'string' },
      rpc: { type: 'string' },
      target: { type: 'string', default: '1.5' },
      every: { type: 'string', default: '15' },
      once: { type: 'boolean', default: false },
      warn: { type: 'string' },
    },
  });
  if (values.help) return usage;

  if (values.network !== 'testnet' && values.network !== 'mainnet') {
    throw new UsageError(`unknown network: ${values.network}`);
  }
  const network = values.network;

  if (positionals[0] === 'watch') {
    const every = Number(values.every);
    if (!(every >= 1)) throw new UsageError(`not a number of seconds: ${values.every}`);
    const address = process.env['SAFER_ALERTS'];
    const { text, ok } = await watch(createTestnet(), positionals[1] ?? '', {
      every: every * 1000,
      once: values.once,
      warn: values.warn === undefined ? undefined : parseWad(values.warn),
      tell: address ? tellAt(address) : undefined,
      say: (line) => process.stdout.write(`${line}\n`),
    });
    // So that cron, or GitHub, tells whoever owes that nothing protects them now, or that an alert did not arrive.
    if (!ok) process.exitCode = 1;
    return text;
  }

  const { title, read } = chooseReader(positionals[0], positionals[1], network, values.pool);
  const { ledger, value } = await snapshot(
    values.rpc === undefined
      ? connect(networks[network])
      : rpcTransport({ url: values.rpc, networkPassphrase: networks[network].passphrase }),
    async (view, ledger) => {
      const account = await read(view, ledger);
      const names = await readTokenNames(
        view,
        account.prices.map(({ asset }) => asset),
      );
      return { account, names };
    },
  );
  return renderReport({ title, ledger, ...value, target: parseWad(values.target) });
}

try {
  process.stdout.write(await run(process.argv.slice(2)));
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  process.stderr.write(`safer: ${reason}\n${error instanceof UsageError ? `\n${usage}` : ''}`);
  process.exitCode = 1;
}
