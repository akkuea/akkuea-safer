import type { ToSign } from '@akkuea/safer-actions';
import { networks } from '@akkuea/safer-soroban';

interface Asked {
  readonly address: string;
  readonly networkPassphrase: string;
}

/**
 * Whoever signs, as SEP-43 describes a wallet. So the module of any wallet of Stellar Wallets Kit fits,
 * with the address that it gave. Keys stay there.
 */
export interface Wallet {
  readonly address: string;
  /** Takes what an authorization says, and answers the signature, both in base64. */
  signAuthEntry(entry: string, options: Asked): Promise<{ readonly signedAuthEntry: string }>;
}

/** A wallet that signs whole transactions too, which only a practice loan needs. */
export interface TransactionWallet extends Wallet {
  signTransaction(xdr: string, options: Asked): Promise<{ readonly signedTxXdr: string }>;
}

export const testnetPassphrase = networks.testnet.passphrase;

export class WalletError extends Error {
  override readonly name = 'WalletError';
}

const SIGNATURE = 64;

/** Asks a wallet for its signature of an authorization. */
export async function askToSign(wallet: Wallet, { xdr }: ToSign): Promise<string> {
  const { address } = wallet;
  const options = { address, networkPassphrase: testnetPassphrase };
  const { signedAuthEntry } = await wallet.signAuthEntry(xdr, options);
  let length = 0;
  try {
    ({ length } = atob(signedAuthEntry));
  } catch {
    // Not base64, so not a signature.
  }
  if (length !== SIGNATURE)
    throw new WalletError('the wallet answered something else than a signature');
  return signedAuthEntry;
}
