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
import { follow } from './follow.ts';
import { renderReport } from './report.ts';
import { tellAt } from './alerts.ts';
import type { End, LookOptions } from './look.ts';
import { watch } from './watch.ts';

const usage = `Shows how close a lending position is to liquidation, and looks after a loan on testnet.

  safer xoxno <account number>
  safer blend <address>
  safer follow xoxno <account number>
  safer follow blend <address>
                              reads it again and again, and tells you when health is low
  safer watch <safety net>... sends signed repayments, each when health falls below its limit

Options
  --network <name>   testnet (default) or mainnet
  --rpc <url>        Stellar RPC server, public ones by default
  --pool <address>   Blend pool, when it is not the default one
  --target <health>  health to suggest a way back to, 1.5 by default
  --every <seconds>  how often to look, 15 by default, or 60 to follow a loan
  --once             look a single time, for something else to repeat. Fails if the net would not work,
                     or if health is low
  --warn <health>    tell you when health is below this. By default 1.25, or a twentieth above the
                     limit of a net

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
      every: { type: 'string' },
      once: { type: 'boolean', default: false },
      warn: { type: 'string' },
    },
  });
  if (values.help) return usage;

  if (values.network !== 'testnet' && values.network !== 'mainnet') {
    throw new UsageError(`unknown network: ${values.network}`);
  }
  const network = values.network;

  const [command] = positionals;
  const every = Number(values.every ?? (command === 'follow' ? 60 : 15)) * 1000;
  if (!(every >= 1000)) throw new UsageError(`not a number of seconds: ${String(values.every)}`);
  const warn = values.warn === undefined ? undefined : parseWad(values.warn);
  /** Sees to it that cron, or GitHub, tells whoever owes when all is not well. */
  const watching = async (begin: (options: LookOptions) => Promise<End>): Promise<string> => {
    const address = process.env['SAFER_ALERTS'];
    const { text, ok } = await begin({
      every,
      once: values.once,
      tell: address ? tellAt(address) : undefined,
      say: (line) => process.stdout.write(`${line}\n`),
    });
    if (!ok) process.exitCode = 1;
    return text;
  };

  if (command === 'watch') {
    const nets = positionals.slice(1);
    return watching((options) => watch(createTestnet(), nets, { ...options, warn }));
  }

  const [protocol, id] = command === 'follow' ? positionals.slice(1) : positionals;
  const { title, read } = chooseReader(protocol, id, network, values.pool);
  const transport =
    values.rpc === undefined
      ? connect(networks[network])
      : rpcTransport({ url: values.rpc, networkPassphrase: networks[network].passphrase });
  const target = parseWad(values.target);
  const look = async () => {
    const { ledger, value } = await snapshot(transport, async (view, ledger) => {
      const account = await read(view, ledger);
      const names = await readTokenNames(
        view,
        account.prices.map(({ asset }) => asset),
      );
      return { account, names };
    });
    return { ledger, ...value, target };
  };
  if (command !== 'follow') return renderReport({ title, ...(await look()) });

  const subject =
    protocol === 'xoxno'
      ? `Your XOXNO account ${id ?? ''} on ${network}`
      : `Your Blend loan on ${network}`;
  return watching((options) =>
    follow(look, { ...options, subject, warn: warn ?? parseWad('1.25') }),
  );
}

try {
  process.stdout.write(await run(process.argv.slice(2)));
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  process.stderr.write(`safer: ${reason}\n${error instanceof UsageError ? `\n${usage}` : ''}`);
  process.exitCode = 1;
}
