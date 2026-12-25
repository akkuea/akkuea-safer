import { encode, type Recording } from '@akkuea/safer-soroban';
import type { xdr } from '@stellar/stellar-sdk';

/** Stand-ins for whoever a recording is about. Nobody holds the key of this address. */
export const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
export const NO_ACCOUNT = 0n;

/**
 * Takes the holder out of a recording, so that it can be kept as a test. The adapters only name the
 * holder in the arguments of a call, never in what the contract answers.
 */
export function anonymize(recording: Recording, holder: string | bigint): Recording {
  const [from, to] = (
    typeof holder === 'string'
      ? [encode.address(holder), encode.address(NOBODY)]
      : [encode.u64(holder), encode.u64(NO_ACCOUNT)]
  ).map((value: xdr.ScVal) => value.toXdr('base64'));
  const calls = Object.entries(recording.calls).map(([call, answer]) => [
    call
      .split(' ')
      .map((part) => (part === from ? to : part))
      .join(' '),
    answer,
  ]);
  return { ledger: recording.ledger, calls: Object.fromEntries(calls) as Recording['calls'] };
}
