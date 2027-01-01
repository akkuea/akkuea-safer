import { healthFactor, parseWad } from '@akkuea/safer-core';
import type { Lookup, ValuedLoan } from '../shared/loans.ts';
import { loanIdFrom, type MisuseAnswer, type NetLook, type Protocol } from '../shared/testnet.ts';
import { ActError, ask as askServer, fetchLoans } from './api.ts';
import { firstPlan } from './risk.ts';
import { onTestnet } from './route.ts';
import {
  aMoment,
  change,
  openPractice,
  problemOf,
  signAhead,
  type Asker,
  type KeptNet,
  type Problem,
  type StepDone,
  type Wish,
} from './testnet.ts';
import type { Signer } from './wallet.ts';

/** What one press does, in this order. */
export const DEMO_STEPS = ['open', 'sign', 'steal', 'fall', 'rescue', 'return'] as const;
export type DemoStep = (typeof DEMO_STEPS)[number];

/** A whole rescue on testnet, as far as it has come. Every part is there once it happened. */
export interface Demo {
  readonly protocol: Protocol;
  /** The step that is going on, or the one where it stopped. `null` once all are done. */
  readonly at: DemoStep | null;
  /** The other protocol lent nothing, so it went on in this one. */
  readonly moved: boolean;
  readonly opened: readonly StepDone[];
  /** The loan before the net paid, and after. */
  readonly before?: ValuedLoan;
  readonly after?: ValuedLoan;
  readonly net?: KeptNet;
  /** What Stellar said to whoever tried to steal. */
  readonly answers?: readonly MisuseAnswer[];
  /** The transaction that brought health down. */
  readonly fell?: string;
  /** The net, once it was sent. */
  readonly look?: NetLook;
  /** The transaction that gave the test money back. */
  readonly settled?: string;
  /** How long it took from the press to the rescue. */
  readonly seconds?: number;
  readonly problem?: Problem;
}

export const demoOf = (protocol: Protocol): Demo => ({
  protocol,
  at: 'open',
  moved: false,
  opened: [],
});

/** Whether it is still going. */
export const isGoing = (demo: Demo | null): boolean =>
  demo !== null && demo.at !== null && !demo.problem;

const WISH: Wish = {
  limit: parseWad('1.20'),
  days: 7,
  half: true,
  goal: null,
  from: 'wallet',
  twice: false,
};
/**
 * A loan that somebody left closer than the first, or farther than the second, starts over. Closer, there would be
 * nothing to see. Farther, as a copy of a real loan can be, the net would pay next to nothing.
 */
const FAR_ENOUGH = parseWad('1.25');
const TOO_FAR = parseWad('1.35');
/** How often to look for the payment. A look can take a ledger or two. */
const LOOKS = 12;

/** What a rescue needs from outside, so that tests need no network. */
export interface Hands {
  readonly ask: Asker;
  readonly read: (of: string) => Promise<Lookup>;
  readonly pause: () => Promise<void>;
  /** In milliseconds. */
  readonly now: () => number;
}
const hands: Hands = {
  ask: askServer,
  read: fetchLoans,
  pause: aMoment,
  now: Date.now,
};

/**
 * Opens a loan, signs a net for it, tries to steal with the signature, makes health fall, lets the net
 * repay, and gives the money back. All of it happens on testnet. It tells every step and never throws: what
 * went wrong is in `problem`.
 */
export async function runDemo(
  signer: Signer,
  protocol: Protocol,
  tell: (demo: Demo) => void,
  { ask, read, pause, now }: Hands = hands,
): Promise<Demo> {
  const begin = now();
  let demo = demoOf(protocol);
  const show = (more: Partial<Demo>) => {
    demo = { ...demo, ...more };
    tell(demo);
  };
  const nothing = () => undefined;

  const loanNow = async (id: string): Promise<ValuedLoan> => {
    const { loans } = await read(onTestnet(signer.address));
    const loan = loans.find((candidate) => candidate.id === id);
    if (loan?.status !== 'valued') throw new ActError('unreachable');
    return loan;
  };
  const open = async (): Promise<ValuedLoan> => {
    const lend = () =>
      openPractice(
        signer,
        demo.protocol,
        (opened) => {
          show({ opened });
        },
        ask,
        pause,
      );
    const id = await lend();
    const loan = await loanNow(id);
    const health = healthFactor(loan.position) ?? 0n;
    if (health >= FAR_ENOUGH && health <= TOO_FAR) return loan;
    await change(signer, 'settle', loanIdFrom(id), nothing, ask, pause);
    return loanNow(await lend());
  };

  try {
    let before: ValuedLoan;
    try {
      before = await open();
    } catch (error) {
      // The test markets lend a limited amount. When one has nothing left, the other may.
      if (!(error instanceof ActError && error.failure === 'refused')) throw error;
      const other = protocol === 'xoxno' ? 'blend' : 'xoxno';
      show({ protocol: other, moved: true, opened: [] });
      before = await open();
    }
    show({ before, at: 'sign' });

    const plan = firstPlan(before.position);
    const leg = before.position.debt.find(({ market }) => market === plan?.market);
    if (!plan || !leg) throw new ActError('unreachable');
    const text = await signAhead(signer, before, plan, WISH, nothing, ask);
    const net: KeptNet = {
      net: text,
      owner: signer.address,
      loan: before.id,
      limit: WISH.limit,
      amount: plan.amount,
      asset: before.names[leg.asset] ?? leg.asset,
    };
    show({ net, at: 'steal' });

    show({ answers: await ask({ do: 'misuse', net: text }), at: 'fall' });

    const fell = await change(signer, 'fall', loanIdFrom(before.id), nothing, ask, pause);
    show({ fell, net: { ...net, fell }, at: 'rescue' });

    let look = await ask({ do: 'look', net: text });
    for (let tries = 1; look.state === 'waiting' && tries < LOOKS; tries++) {
      await pause();
      look = await ask({ do: 'look', net: text });
    }
    if (look.state !== 'sent') throw new ActError('refused', look.state);
    const after = await loanNow(before.id);
    const kept = { ...net, fell, ...(look.hash !== undefined && { hash: look.hash }) };
    const seconds = Math.round((now() - begin) / 1000);
    show({ look, after, net: kept, seconds, at: 'return' });

    const settled = await change(signer, 'settle', loanIdFrom(before.id), nothing, ask, pause);
    show({ settled, net: { ...kept, settled }, at: null });
  } catch (error) {
    show({ problem: problemOf(error) });
  }
  return demo;
}

/** The nets of this browser with one more, or with what is new about it. */
export const withNet = (nets: readonly KeptNet[], net: KeptNet): readonly KeptNet[] =>
  nets.some((kept) => kept.net === net.net)
    ? nets.map((kept) => (kept.net === net.net ? { ...kept, ...net } : kept))
    : [net, ...nets];
