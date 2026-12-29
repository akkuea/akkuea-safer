#!/usr/bin/env bun
/**
 * Testnet is erased from time to time, and its transactions with it. So the ones that the README shows
 * are kept here as Stellar gave them, and this checks them without a network.
 *
 *   bun run evidence          check what is kept
 *   bun run evidence --save   read them again from Stellar, and keep that
 */
import { networks } from '@akkuea/safer-soroban';
import { rpc } from '@stellar/stellar-sdk';
import kept from './evidence.json' with { type: 'json' };
import { checkEvidence, type Kept } from './rescues.ts';

async function save(all: readonly Kept[]): Promise<Kept[]> {
  const server = new rpc.Server(networks.testnet.servers[0].url);
  return Promise.all(
    all.map(async (one) => {
      const found = await server.getTransaction(one.hash);
      if (found.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
        throw new Error(`Stellar no longer has ${one.hash}`);
      }
      return {
        ...one,
        ledger: found.ledger,
        // The library says that this is a number, and passes on the text that the server sent.
        at: Number(String(found.createdAt)),
        envelope: found.envelopeXdr.toXdr('base64'),
        result: found.resultXdr.toXdr('base64'),
      };
    }),
  );
}

const isSaving = process.argv.includes('--save');
const all = isSaving ? await save(kept as Kept[]) : (kept as Kept[]);
for (const line of checkEvidence(all)) console.log(`PASS  ${line}`);
if (isSaving) {
  await Bun.write(new URL('evidence.json', import.meta.url), `${JSON.stringify(all, null, 2)}\n`);
}
