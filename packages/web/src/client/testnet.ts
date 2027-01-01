import type { LoanId } from '@akkuea/safer-actions';
import { parseWad, reserveIn, WAD } from '@akkuea/safer-core';
import { COPIES } from '../shared/testnet.ts';
import type { ActFailure, Ask, AnswerTo, NetLook, Protocol, ToSign } from '../shared/testnet.ts';
import type { ValuedLoan } from '../shared/loans.ts';
import { ActError, ask as askServer } from './api.ts';
import type { Plan } from './risk.ts';
import type { Copied } from './route.ts';
import {
  practiceSigner,
  varialSigner,
  WalletError,
  type Signer,
  type WalletProblem,
} from './wallet.ts';

/** A step on the way to a practice loan, with the transaction that did it. */
export interface StepDone {
  readonly step: 'fund' | 'trust' | 'supply' | 'borrow';
  readonly hash?: string;
}

/** Something that takes a while, and how it is going. */
export type Work =
  | {
      readonly what: 'practice';
      readonly protocol: Protocol;
      readonly done: readonly StepDone[];
      readonly signing: boolean;
      readonly problem?: Problem;
    }
  | {
      readonly what: 'pay' | 'net' | 'reserve' | 'cancel' | 'fall' | 'settle';
      readonly signing: boolean;
      readonly problem?: Problem;
      /** The transaction that paid. */
      readonly hash?: string;
    };

export interface Problem {
  readonly why: ActFailure | WalletProblem;
  /** What the network said, in its own words. */
  readonly said?: string;
}

/** A safety net that somebody signed in this browser. */
export interface KeptNet {
  /** As text, to send or to hand to somebody. */
  readonly net: string;
  readonly owner: string;
  readonly loan: string;
  readonly limit: bigint;
  readonly amount: bigint;
  readonly asset: string;
  /** The safety net of the second step, when this is the first. */
  readonly then?: string;
  /** The transaction in which its owner made health fall. */
  readonly fell?: string;
  /** The transaction in which its owner gave the borrowed money back. */
  readonly settled?: string;
  /** The transaction that used it, if this browser saw it. */
  readonly hash?: string;
  /** The transaction that cancelled it. */
  readonly cancelled?: string;
}

/** When a new safety net should act, and how. */
export interface Wish {
  readonly limit: bigint;
  readonly days: number;
  /** Whether to sign half of the amount too, for a wallet that holds less by then. */
  readonly half: boolean;
  /** The health to go back to from the limit, which then decides the amount of the plan. */
  readonly goal: bigint | null;
  /** What pays: the wallet, or collateral of the same asset that is in the loan. */
  readonly from: 'wallet' | 'loan';
  /** Whether to pay one half at the limit, and the other only if health goes on falling. */
  readonly twice: boolean;
}

/** One safety net of the one or two that a wish takes. */
export interface Step {
  readonly limit: bigint;
  readonly amount: bigint;
}

/** What to sign for a wish. The second step acts halfway between the limit and liquidation. */
export function stepsOf(
  { amount }: Pick<Plan, 'amount'>,
  { limit, twice }: Pick<Wish, 'limit' | 'twice'>,
): readonly Step[] {
  if (!twice) return [{ limit, amount }];
  const first = (amount + 1n) / 2n;
  return [
    { limit, amount: first },
    { limit: WAD + (limit - WAD) / 2n, amount: amount - first },
  ];
}

/**
 * How much collateral a loan lacks to make the repayment of a plan by itself. Nothing when it is a thousandth or
 * less, because a deposit comes back a hair smaller.
 */
export function lacksFor({ position }: Pick<ValuedLoan, 'position'>, plan: Plan): bigint {
  const lacks = plan.amount - (reserveIn(position, plan.market)?.amount ?? 0n);
  return lacks * 1000n > plan.amount ? lacks : 0n;
}

/** What a net will pay: the plan, or what the loan holds when that is a hair less. */
export function paidBy(
  { position }: Pick<ValuedLoan, 'position'>,
  { market, amount }: Plan,
  { from }: Pick<Wish, 'from'>,
): bigint {
  const held = from === 'loan' ? reserveIn(position, market)?.amount : undefined;
  return held !== undefined && held < amount ? held : amount;
}

export type Asker = <A extends Ask>(ask: A) => Promise<AnswerTo<A>>;

export function problemOf(error: unknown): Problem {
  if (error instanceof WalletError) return { why: error.problem };
  if (error instanceof ActError) {
    return { why: error.failure, ...(error.reason !== undefined && { said: error.reason }) };
  }
  return { why: 'unreachable' };
}

/** Signs a transaction and sends it. Returns its hash. */
async function signAndSend(signer: Signer, toSign: ToSign, ask: Asker): Promise<string> {
  const { xdr, signature } = await signer.transaction(toSign);
  const { hash } = await ask({ do: 'send', xdr, owner: signer.address, signature });
  return hash;
}

/** Somebody else got in the way. Two who wait the same would meet again, so nobody does. */
export const aMoment = (most = 6_000): Promise<void> =>
  new Promise((done) => {
    setTimeout(done, Math.random() * most);
  });

/** The health of a copy: the one of the real loan, or the nearest that the contracts of testnet can give. */
export function copyOf({ health }: Copied): bigint {
  const real = parseWad(health);
  const { lowest, highest } = COPIES;
  return real < lowest ? lowest : real > highest ? highest : real;
}

/** Goes through the steps of a practice loan, and returns the loan. Safe to start again midway. */
export async function openPractice(
  signer: Signer,
  protocol: Protocol,
  tell: (done: readonly StepDone[], signing: boolean) => void,
  ask: Asker = askServer,
  pause: () => Promise<void> = aMoment,
  like?: bigint,
): Promise<string> {
  let done: readonly StepDone[] = [];
  let failures = 0;
  for (;;) {
    const next = await ask({
      do: 'practice',
      protocol,
      owner: signer.address,
      ...(like !== undefined && { like }),
    });
    if (next.step === 'done') return next.loan;
    if (next.step === 'fund') {
      done = [...done, { step: 'fund' }];
    } else {
      tell(done, true);
      try {
        const hash = await signAndSend(signer, next.toSign, ask);
        done = [...done, { step: next.step, hash }];
      } catch (error) {
        // XOXNO numbers its accounts, so one of two people in the same ledger has to try again.
        if (!(error instanceof ActError && error.failure === 'refused') || ++failures > 5) {
          throw error;
        }
        tell(done, false);
        await pause();
      }
    }
    tell(done, false);
  }
}

/** What the protocols call a loan, from what the page knows of it. */
export const loanOf = ({ source }: ValuedLoan): LoanId =>
  source.protocol === 'xoxno'
    ? { protocol: source.protocol, account: source.account }
    : { protocol: source.protocol, pool: source.pool };

/**
 * Prepares something, signs it and sends it. When it fails in a ledger, because somebody else moved the same
 * market at that moment, nothing changed, so a practice key tries again. A wallet would have to ask its
 * owner every time, so there the page says what happened.
 */
async function carryOut(
  signer: Signer,
  prepare: () => Promise<ToSign>,
  tell: () => void,
  ask: Asker,
  pause: () => Promise<void>,
): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    const toSign = await prepare();
    tell();
    try {
      return await signAndSend(signer, toSign, ask);
    } catch (error) {
      const isUnlucky = error instanceof ActError && error.reason?.endsWith(': FAILED') === true;
      if (!isUnlucky || signer.kind !== 'practice' || attempt === 4) throw error;
      await pause();
    }
  }
}

/** Repays or adds collateral now. Returns the transaction. */
export async function payNow(
  signer: Signer,
  loan: ValuedLoan,
  { kind, market, amount }: Plan,
  tell: () => void,
  ask: Asker = askServer,
  pause: () => Promise<void> = aMoment,
): Promise<string> {
  const owner = signer.address;
  const pay = { do: 'pay', kind, loan: loanOf(loan), owner, market, amount } as const;
  return carryOut(signer, () => ask(pay), tell, ask, pause);
}

/** Signs a repayment for later. */
export async function signAhead(
  signer: Signer,
  loan: ValuedLoan,
  { market, amount }: Plan,
  { limit, days, half, from }: Pick<Wish, 'limit' | 'days' | 'half' | 'from'>,
  tell: () => void,
  ask: Asker = askServer,
): Promise<string> {
  const owner = signer.address;
  const unsigned = await ask({
    do: 'net',
    loan: loanOf(loan),
    owner,
    market,
    amount,
    days,
    // The collateral of a loan is there or it is not, so there is nothing to halve.
    half: half && from === 'wallet',
    ...(from === 'loan' && { fromLoan: { limit } }),
  });
  tell();
  const signatures: string[] = [];
  // One after another, because a wallet shows them so.
  for (const part of unsigned) signatures.push(await signer.authorization(part));
  const { net } = await ask({ do: 'seal', unsigned, signatures, limit });
  return net;
}

/**
 * Takes collateral out of a practice loan until its health is low, or repays it with all that is left.
 * Returns the transaction.
 */
export async function change(
  signer: Signer,
  what: 'fall' | 'settle',
  loan: LoanId,
  tell: () => void,
  ask: Asker = askServer,
  pause: () => Promise<void> = aMoment,
): Promise<string> {
  const prepare = () => ask({ do: what, loan, owner: signer.address });
  return carryOut(signer, prepare, tell, ask, pause);
}

/** Makes a safety net worthless, for whoever has it. Returns the transaction. */
export async function cancelNet(
  signer: Signer,
  net: string,
  tell: () => void,
  ask: Asker = askServer,
): Promise<string> {
  const unsigned = await ask({ do: 'cancel', net });
  tell();
  const signature = await signer.authorization(unsigned);
  const { hash } = await ask({ do: 'drop', unsigned, signature });
  return hash;
}

export const signerOf = (kind: Signer['kind']): Promise<Signer> =>
  kind === 'varial' ? varialSigner() : practiceSigner();

/** Whether looking again could change anything. */
export const isOver = ({ state }: NetLook): boolean =>
  state === 'sent' || state === 'used' || state === 'expired';
