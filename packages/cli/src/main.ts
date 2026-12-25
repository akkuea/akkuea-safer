#!/usr/bin/env bun
import { parseArgs } from 'node:util';
import { pools, readBlendAccount } from '@akkuea/safer-blend';
import { parseWad, type LendingAccount } from '@akkuea/safer-core';
import { decode, rpcTransport, snapshot, type LedgerInfo, type View } from '@akkuea/safer-soroban';
import { controllers, readXoxnoAccount } from '@akkuea/safer-xoxno';
import { Networks } from '@stellar/stellar-sdk';
import { renderReport } from './report.ts';

const usage = `Shows how close a lending position is to liquidation. Read-only.

  safer xoxno <account number>
  safer blend <address>

Options
  --network <name>   testnet (default) or mainnet
  --rpc <url>        Stellar RPC server, required on mainnet
  --pool <address>   Blend pool, when it is not the default one
  --target <health>  health to suggest a way back to, 1.5 by default
`;

const networks = {
  testnet: { passphrase: Networks.TESTNET, url: 'https://soroban-testnet.stellar.org' },
  // Every provider asks for an account of your own here.
  mainnet: { passphrase: Networks.PUBLIC, url: undefined },
};
type NetworkName = keyof typeof networks;

class UsageError extends Error {}

type Reader = (view: View, ledger: LedgerInfo) => Promise<LendingAccount>;

function chooseReader(
  protocol: string | undefined,
  id: string | undefined,
  network: NetworkName,
  pool: string = pools[network],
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
    },
  });
  if (values.help) return usage;

  if (values.network !== 'testnet' && values.network !== 'mainnet') {
    throw new UsageError(`unknown network: ${values.network}`);
  }
  const network = values.network;
  const { passphrase } = networks[network];
  const url = values.rpc ?? networks[network].url;
  if (url === undefined) throw new UsageError(`--rpc is required on ${network}`);

  const { title, read } = chooseReader(positionals[0], positionals[1], network, values.pool);
  const { ledger, value } = await snapshot(
    rpcTransport({ url, networkPassphrase: passphrase }),
    async (view, ledger) => {
      const account = await read(view, ledger);
      const symbols = await Promise.all(
        account.prices.map(async ({ asset }) => {
          const symbol = await view({ contract: asset, method: 'symbol' }, decode.string);
          // The contract of the network's own token answers 'native'.
          return [asset, symbol === 'native' ? 'XLM' : symbol] as const;
        }),
      );
      return { account, symbols: new Map(symbols) };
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
