import { decode, encode, snapshot, type Transport } from '@akkuea/safer-soroban';
import { rpc, xdr } from '@stellar/stellar-sdk';

const { address, bool } = decode;

/** XOXNO numbers its accounts from 1. Stops after a long run of numbers that nobody uses. */
export async function findXoxnoAccounts(
  transport: Transport,
  controller: string,
  { batch = 10, emptyBatches = 5 }: { batch?: number; emptyBatches?: number } = {},
): Promise<bigint[]> {
  const found: bigint[] = [];
  let empty = 0;
  for (let first = 1n; empty < emptyBatches; first += BigInt(batch)) {
    const candidates = Array.from({ length: batch }, (_, offset) => first + BigInt(offset));
    const { value: exists } = await snapshot(transport, (view) =>
      Promise.all(
        candidates.map((account) =>
          view(
            { contract: controller, method: 'account_exists', args: [encode.u64(account)] },
            bool,
          ),
        ),
      ),
    );
    const present = candidates.filter((_, index) => exists[index]);
    found.push(...present);
    empty = present.length === 0 ? empty + 1 : 0;
  }
  return found;
}

/** Everyone who borrowed from a Blend pool in the ledgers that the server still keeps. */
export async function findBlendBorrowers(rpcUrl: string, pool: string): Promise<string[]> {
  const server = new rpc.Server(rpcUrl);
  const topic = xdr.ScVal.scvSymbol('borrow').toXdr('base64');
  const filters: rpc.Api.EventFilter[] = [
    { type: 'contract', contractIds: [pool], topics: [[topic, '*', '*']] },
  ];
  const { oldestLedger, latestLedger } = await server.getHealth();
  const borrowers = new Set<string>();

  // The oldest ledger can expire while we ask for it.
  let page = await server.getEvents({ filters, startLedger: oldestLedger + 100, limit: 1000 });
  for (;;) {
    for (const event of page.events) {
      const [, , user] = event.topic;
      if (user) borrowers.add(address(user));
    }
    // A cursor starts with the ledger it stopped at, in the high half of a 64-bit number.
    const reached = Number(BigInt(page.cursor.split('-')[0] ?? 0) >> 32n);
    if (reached >= latestLedger) return [...borrowers];
    page = await server.getEvents({ filters, cursor: page.cursor, limit: 1000 });
  }
}
