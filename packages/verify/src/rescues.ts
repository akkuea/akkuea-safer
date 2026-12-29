import { termsOf, type NetTerms } from '@akkuea/safer-actions';
import { networks } from '@akkuea/safer-soroban';
import {
  buildAuthorizationEntryPreimage,
  hash,
  Keypair,
  scValToNative,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';

export interface Kept {
  /** Which rescue it belongs to, and which part of it this is. */
  readonly rescue: string;
  readonly part: 'fall' | 'auction' | 'net';
  readonly hash: string;
  readonly ledger: number;
  /** When its ledger closed, in Unix seconds. */
  readonly at: number;
  /** The transaction with its signatures, and what came of it, as Stellar encodes them. */
  readonly envelope: string;
  readonly result: string;
}

const { passphrase } = networks.testnet;

function open({ hash: name, envelope, result }: Kept) {
  const transaction = TransactionBuilder.fromXdr(envelope, passphrase);
  if ('innerTransaction' in transaction) throw new Error(`${name} pays for another one`);
  const own = transaction.hash();
  if (Buffer.from(own).toString('hex') !== name) throw new Error(`${name} is something else`);
  const [signature] = transaction.signatures;
  const isSigned =
    signature !== undefined &&
    Keypair.fromPublicKey(transaction.source).verify(own, signature.signature);
  if (!isSigned) throw new Error(`${name} is not signed by who sent it`);
  if (xdr.TransactionResult.fromXdr(result, 'base64').result.type !== 'txSuccess') {
    throw new Error(`${name} failed`);
  }
  const [operation] = transaction.operations;
  if (
    operation?.type !== 'invokeHostFunction' ||
    operation.func.type !== 'hostFunctionTypeInvokeContract'
  ) {
    throw new Error(`${name} calls no contract`);
  }
  const { functionName, args } = operation.func.invokeContract;
  return {
    source: transaction.source,
    method: String(functionName),
    args: args.map((value): unknown => scValToNative(value)),
    auth: operation.auth ?? [],
  };
}

/** The terms of the safety net in a transaction, if the borrower signed it and somebody else sent it. */
function netIn(one: Kept): NetTerms {
  const { source, auth } = open(one);
  const [entry, ...others] = auth;
  if (!entry || others.length > 0) throw new Error(`${one.hash} has no single authorization`);
  const terms = termsOf(entry.toXdr('base64'));
  if (terms.owner === source) throw new Error(`${one.hash} was sent by the borrower`);
  const signed = hash(buildAuthorizationEntryPreimage(entry, terms.expires, passphrase).toXdr());
  const { credentials } = entry;
  const [half] = (
    credentials.type === 'sorobanCredentialsAddressV2'
      ? scValToNative(credentials.addressV2.signature)
      : []
  ) as { signature: Uint8Array }[];
  const key = Keypair.fromPublicKey(terms.owner);
  if (!half || !key.verify(signed, half.signature)) {
    throw new Error(`${one.hash} is not signed by the borrower`);
  }
  return terms;
}

/** Checks every rescue, and says what each one shows. Throws at the first thing that does not hold. */
export function checkEvidence(all: readonly Kept[]): string[] {
  const rescues = new Map<string, Kept[]>();
  for (const one of all) rescues.set(one.rescue, [...(rescues.get(one.rescue) ?? []), one]);
  return [...rescues].map(([rescue, parts]) => {
    const [before, after] = parts;
    if (!before || after?.part !== 'net') throw new Error(`${rescue} has no safety net`);
    const terms = netIn(after);
    if (before.ledger >= after.ledger) throw new Error(`${rescue} is in the wrong order`);
    const { source, args } = open(before);
    const isAuction = before.part === 'auction';
    // Who falls is who takes the collateral out. Whose liquidation it is comes second in that call.
    if ((isAuction ? args[1] : source) !== terms.owner) throw new Error(`${rescue} mixes people`);
    if (terms.stopsAuction !== isAuction) throw new Error(`${rescue} used the wrong signature`);
    const what = isAuction ? 'somebody opened a liquidation' : 'the borrower took collateral out';
    return `${rescue}: ${what} in ledger ${before.ledger}, and in ledger ${after.ledger} somebody else sent the repayment that the borrower had signed`;
  });
}
