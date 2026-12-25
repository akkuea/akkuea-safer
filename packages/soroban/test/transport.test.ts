import { afterAll, beforeAll, expect, test } from 'bun:test';
import { Networks, SorobanDataBuilder, xdr } from '@stellar/stellar-sdk';
import { ContractError, rpcTransport, type Transport } from '../src/index.ts';

const CONTRACT = 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF';

/** A local stand-in for a Stellar RPC server, so the request and the parsing are the real ones. */
let server: ReturnType<typeof Bun.serve>;
let transport: Transport;
let result: Record<string, unknown>;

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    async fetch(request) {
      const { id } = (await request.json()) as { id: unknown };
      return Response.json({ jsonrpc: '2.0', id, result });
    },
  });
  transport = rpcTransport({
    url: server.url.href,
    networkPassphrase: Networks.TESTNET,
    allowHttp: true,
  });
});
afterAll(() => server.stop());

test('reads the latest ledger and when it closed', async () => {
  result = { status: 'NOT_FOUND', latestLedger: 42, latestLedgerCloseTime: '1766666666' };
  expect(await transport.latestLedger()).toEqual({ sequence: 42, closedAt: 1766666666 });
});

test('returns the value and the ledger it came from', async () => {
  const value = xdr.ScVal.scvU32(7);
  result = {
    latestLedger: 42,
    minResourceFee: '1',
    transactionData: new SorobanDataBuilder().build().toXdr('base64'),
    results: [{ auth: [], xdr: value.toXdr('base64') }],
  };
  const seen = await transport.simulate({ contract: CONTRACT, method: 'value' });
  expect(seen.ledger).toBe(42);
  expect(seen.value.equals(value)).toBe(true);
});

test("carries the contract's error number", async () => {
  result = {
    latestLedger: 42,
    error: 'HostError: Error(Contract, #1205)\n\nEvent log (newest first): ...',
  };
  const error = await transport
    .simulate({ contract: CONTRACT, method: 'submit' })
    .catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(ContractError);
  expect(error).toMatchObject({ code: 1205, ledger: 42 });
  expect(String(error)).toContain('submit on CCEBVDYM');
});

test('has no error number for a failure of the host', async () => {
  result = { latestLedger: 42, error: 'HostError: Error(Storage, MissingValue)' };
  const error = await transport
    .simulate({ contract: CONTRACT, method: 'value' })
    .catch((reason: unknown) => reason);
  expect(error).toMatchObject({ code: null });
});
