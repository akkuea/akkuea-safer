import type { LoanId, Misuse, UnsignedNet } from '@akkuea/safer-actions';
import type { Failure } from './loans.ts';

/** Why nothing was done. */
export type ActFailure = Failure /** The network or the protocol said no, and why. */ | 'refused';

export type Protocol = LoanId['protocol'];

/** The healths that the contracts of testnet can give a copy of a loan. */
export const COPIES = { lowest: 1_150000000000000000n, highest: 10_000000000000000000n } as const;

/** What the page asks the server to do on testnet. The keys never leave the browser. */
export type Ask =
  /** What to sign next on the way to a practice loan. */
  | {
      readonly do: 'practice';
      readonly protocol: Protocol;
      readonly owner: string;
      /** The health to end with, for a copy of a real loan. */
      readonly like?: bigint;
    }
  /** A repayment or a deposit, to sign now. */
  | ({ readonly do: 'pay'; readonly kind: 'repay' | 'add' } & Amount)
  /** A repayment to sign in advance, and half of it for a wallet that holds less by then. */
  | ({
      readonly do: 'net';
      readonly days: number;
      readonly half: boolean;
      /** Collateral of the loan pays instead, if it holds some of what it owes. */
      readonly fromLoan?: { readonly limit: bigint };
    } & Amount)
  /** Puts the signatures in a safety net, one for each thing that there was to sign. */
  | {
      readonly do: 'seal';
      readonly unsigned: readonly UnsignedNet[];
      readonly signatures: readonly string[];
      readonly limit: bigint;
    }
  /** Sends a transaction. One that its wallet already signed needs no `signature`. */
  | {
      readonly do: 'send';
      readonly xdr: string;
      readonly owner: string;
      readonly signature: string | null;
    }
  /** What to sign to take collateral out of a practice loan, so that its health falls. */
  | { readonly do: 'fall'; readonly loan: LoanId; readonly owner: string }
  /** What to sign to repay a practice loan with all that is left, so that others can borrow it. */
  | { readonly do: 'settle'; readonly loan: LoanId; readonly owner: string }
  /** What to sign to make a safety net worthless. */
  | { readonly do: 'cancel'; readonly net: string }
  /** Sends that, signed. */
  | { readonly do: 'drop'; readonly unsigned: UnsignedNet; readonly signature: string }
  /** Tries to use the signature of a safety net for something else, without sending anything. */
  | { readonly do: 'misuse'; readonly net: string }
  /** Looks at the loan of a safety net, and sends the net if it is time. */
  | { readonly do: 'look'; readonly net: string };

interface Amount {
  readonly loan: LoanId;
  readonly owner: string;
  readonly market: string;
  /** As a wad, whatever the decimals of the token. */
  readonly amount: bigint;
}

/** Something to sign: in full, and the 32 bytes that a key signs. */
export interface ToSign {
  readonly xdr: string;
  readonly payload: string;
}

export type PracticeAnswer =
  /** The account now exists and has test money. */
  | { readonly step: 'fund' }
  | { readonly step: 'trust' | 'supply' | 'borrow'; readonly toSign: ToSign }
  /** The loan, by the id that a lookup gives it. */
  | { readonly step: 'done'; readonly loan: string };

/** What a safety net can do, read from what was signed, and how its loan is now. */
export interface NetLook {
  readonly state:
    | 'waiting'
    | 'sent'
    | 'used'
    | 'expired'
    | 'short'
    /** A liquidation has begun, and this net has no half for that. */
    | 'auction'
    /** The signature is not for this. */
    | 'forged'
    | 'refused';
  readonly health: bigint | null;
  /** Health once it was sent. */
  readonly after?: bigint | null;
  /** The transaction that sent it. */
  readonly hash?: string;
  /** Whether a liquidation had begun and sending it called that off. */
  readonly calledOff?: boolean;
  /** Whether it would also work once a liquidation has begun. */
  readonly stopsAuction: boolean;
  /** Whether its owner can bring health below the limit by taking collateral out. */
  readonly canFall: boolean;
  readonly limit: bigint;
  readonly owner: string;
  readonly protocol: Protocol;
  /** The loan, by the id that a lookup gives it. */
  readonly loan: string;
  readonly asset: string;
  /** Which debt, as its protocol names it. */
  readonly market: string;
  /** What it repays, or what it repaid. */
  readonly amount: bigint;
  /** What it repays instead when the wallet does not hold that, the largest first. */
  readonly orElse: readonly bigint[];
  /** What pays: the wallet of whoever owes, or collateral of the same asset in the loan. */
  readonly from: 'wallet' | 'loan';
  /** With collateral of the loan, the health below which the protocol would refuse it. `null` if it already would. */
  readonly lowest?: bigint | null;
  /** Whether the wallet holds less now than all that was signed. */
  readonly holdsLess: boolean;
  readonly secondsLeft: number;
}

export interface Answers {
  readonly practice: PracticeAnswer;
  readonly pay: ToSign;
  /** Each thing to sign, in the order in which it is asked for. */
  readonly net: readonly UnsignedNet[];
  readonly seal: { readonly net: string };
  readonly send: { readonly hash: string };
  readonly fall: ToSign;
  readonly settle: ToSign;
  readonly cancel: UnsignedNet;
  readonly drop: { readonly hash: string };
  readonly misuse: readonly MisuseAnswer[];
  readonly look: NetLook;
}

/** What Stellar said to one use of a signature. */
export interface MisuseAnswer {
  readonly what: Misuse;
  /** Why it refused, in its own words, or null if it would take it. */
  readonly said: string | null;
}

export type AnswerTo<A extends Ask> = Answers[A['do']];

export const loanIdOf = (loan: LoanId): string =>
  loan.protocol === 'xoxno' ? `xoxno-${loan.account}` : `blend-${loan.pool}`;

/** The way back from {@link loanIdOf}. */
export function loanIdFrom(id: string): LoanId {
  const at = id.indexOf('-');
  const name = id.slice(at + 1);
  return id.slice(0, at) === 'blend'
    ? { protocol: 'blend', pool: name }
    : { protocol: 'xoxno', account: name };
}
