import type { Testnet } from '@akkuea/safer-actions';
import type { Wallet } from '@akkuea/safer';
import { networks, type ContractCall } from '@akkuea/safer-soroban';
import {
  Address,
  authorizeEntry,
  BASE_FEE,
  Keypair,
  Operation,
  rpc,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';

const { passphrase, servers } = networks.testnet;
const DAY = 17_280;

/**
 * Has an owner sign any call in advance, and somebody else send it, as with a safety net. Safety nets only
 * allow a repayment, and this is for trying what they do not do yet.
 */
export async function createStranger(testnet: Testnet) {
  const key = Keypair.random();
  await testnet.fund(key.publicKey());
  const server = new rpc.Server(servers[0].url);

  const build = async (call: ContractCall, auth: xdr.SorobanAuthorizationEntry[]) =>
    new TransactionBuilder(await server.getAccount(key.publicKey()), {
      fee: BASE_FEE,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeContractFunction({
          contract: new Address(call.contract).toString(),
          function: call.method,
          args: [...(call.args ?? [])],
          auth,
        }),
      )
      .setTimeout(60)
      .build();

  return {
    /** What the owner signed, and how many payments of a token it also allows. */
    sign: async (wallet: Wallet, call: ContractCall) => {
      const simulated = await server.simulateTransaction(await build(call, []));
      if (rpc.Api.isSimulationError(simulated)) throw new Error(simulated.error);
      const [entry, ...others] = simulated.result?.auth ?? [];
      if (!entry || others.length > 0) throw new Error('it needs more than one signature');
      const signed = await authorizeEntry(
        entry,
        async (preimage) => {
          const { signedAuthEntry } = await wallet.signAuthEntry(preimage.toXdr('base64'), {
            address: wallet.address,
            networkPassphrase: passphrase,
          });
          return Uint8Array.fromBase64(signedAuthEntry);
        },
        simulated.latestLedger + DAY,
        passphrase,
      );
      return { signed, payments: signed.rootInvocation.subInvocations.length };
    },

    /** Sends it. Answers the hash. */
    send: async (call: ContractCall, signed: xdr.SorobanAuthorizationEntry): Promise<string> => {
      const ready = await server.prepareTransaction(await build(call, [signed]));
      ready.sign(key);
      return (await testnet.submit(ready.toXdr())).hash;
    },
  };
}
