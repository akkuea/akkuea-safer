import { parseWad } from '@akkuea/safer-core';
import type { Check, Rehearsed } from '../shared/check.ts';
import type { Failure, Loan, Lookup } from '../shared/loans.ts';
import type { MisuseAnswer, NetLook } from '../shared/testnet.ts';
import type { Demo } from './demo.ts';
import { en, type Language, type Messages } from './messages.en.ts';
import { es } from './messages.es.ts';
import type { Plan } from './risk.ts';
import { EXAMPLE, splitSubject, type Route, type Subject } from './route.ts';
import type { KeptNet, Problem, Wish, Work } from './testnet.ts';
import type { Signer } from './wallet.ts';

export type Reading =
  | { readonly status: 'reading'; readonly of: Subject; readonly slow: boolean }
  | {
      readonly status: 'ready';
      readonly of: Subject;
      readonly lookup: Lookup;
      /** In Unix seconds, by this computer's clock. */
      readonly readAt: number;
      /** How reading it again is going, when somebody asked for that. */
      readonly again: 'no' | 'reading' | 'failed';
    }
  | { readonly status: 'failed'; readonly of: Subject; readonly failure: Failure };

/** Everything the pages depend on. Drawing the same state twice gives the same page. */
export interface State {
  readonly route: Route;
  readonly language: Language;
  readonly dark: boolean;
  /** In Unix seconds. */
  readonly now: number;
  readonly reading: Reading | null;
  readonly search: { readonly text: string; readonly invalid: boolean };
  /** What the tower on screen says about itself. */
  readonly stage: Stage;
  /** What somebody is trying on one loan. */
  readonly trial: Trial;
  /** A plan that the next loan page opens with. */
  readonly carried: Plan | null;
  /** Change of each price in the scenario, in hundredths. */
  readonly scenario: Readonly<Record<string, number>>;
  /** How comparing the loan on screen with its contract went. */
  readonly check: Checking | null;
  /** What the contract said to the plan on screen. */
  readonly rehearsal: Rehearsal | null;
  /** Who signs on testnet. The key itself is never here. */
  readonly wallet: Pick<Signer, 'kind' | 'address'> | null;
  readonly work: Work | null;
  /** When a new safety net should act, and how long it should last. */
  readonly wish: Wish;
  /** The safety nets that were signed in this browser, newest first. */
  readonly nets: readonly KeptNet[];
  /** The safety net on screen. */
  readonly watched: Watched | null;
  /** The rescue that one press started. It goes on while somebody looks at other pages. */
  readonly demo: Demo | null;
}

/** How it goes with the tower, which moves by itself. */
export interface Stage {
  readonly net: 'off' | 'on' | 'used';
  readonly sound: boolean;
  /** Rising once nothing is left of the tower, and high once it covers the words. */
  readonly sea: 'low' | 'rising' | 'high';
  /** The price that starts a liquidation, in words. */
  readonly at: string;
}

export type Checking =
  | { readonly status: 'busy' }
  | { readonly status: 'failed'; readonly failure: Failure }
  /** With how long it took, in milliseconds. */
  | { readonly status: 'done'; readonly check: Check; readonly took: number };

export type Rehearsal =
  | { readonly status: 'busy' | 'failed' }
  | { readonly status: 'done'; readonly rehearsed: Rehearsed };

export const firstWish: Wish = {
  limit: parseWad('1.20'),
  days: 7,
  half: true,
  goal: null,
  from: 'wallet',
  twice: false,
};

/** How everything that asks for more than a lookup starts. */
export const calm = {
  stage: { net: 'off', sound: false, sea: 'low', at: '' },
  check: null,
  rehearsal: null,
  wallet: null,
  work: null,
  wish: firstWish,
  carried: null,
  nets: [],
  watched: null,
  demo: null,
} satisfies Partial<State>;

export interface Watched {
  readonly net: string;
  readonly look: NetLook | null;
  /** The second step, which only matters once the first has paid, or cannot. */
  readonly then: { readonly net: string; readonly look: NetLook | null } | null;
  /** In Unix seconds, by this computer's clock. */
  readonly lookedAt: number;
  readonly busy: boolean;
  readonly problem: Problem | null;
  /** What Stellar said when somebody tried to misuse the signature. */
  readonly misuse:
    | null
    | { readonly status: 'busy' }
    | { readonly status: 'done'; readonly answers: readonly MisuseAnswer[] }
    | { readonly status: 'failed'; readonly problem: Problem };
  /** What somebody just copied. */
  readonly copied: 'address' | 'command' | null;
}

export interface Trial {
  /** The asset whose price moves, when it is not the nearest one. */
  readonly asset: string | null;
  /** In thousandths. */
  readonly move: number;
  readonly plan: Plan | null;
}

export const noTrial: Trial = { asset: null, move: 0, plan: null };

export const messagesOf = ({ language }: Pick<State, 'language'>): Messages =>
  language === 'es' ? es : en;

/** The answer that is on screen, with what every page needs to say about it. */
export interface Shown {
  readonly m: Messages;
  readonly of: Subject;
  readonly lookup: Lookup;
  readonly again: 'no' | 'reading' | 'failed';
  readonly isExample: boolean;
  /** Seconds since it was read. An example never gets old. */
  readonly elapsed: number;
}

export function shownOf(state: State): Shown | null {
  const { reading } = state;
  if (reading?.status !== 'ready') return null;
  const isExample = reading.of === EXAMPLE;
  return {
    m: messagesOf(state),
    of: reading.of,
    lookup: reading.lookup,
    again: reading.again,
    isExample,
    elapsed: isExample ? 0 : Math.max(0, state.now - reading.readAt),
  };
}

/** What to call a loan. Examples have a number, because they have no account. */
export function titleOf({ m, lookup, isExample }: Shown, loan: Loan): string {
  if (isExample) return m.example.name(String(lookup.loans.indexOf(loan) + 1));
  return loan.source.protocol === 'xoxno'
    ? m.source.xoxno(loan.source.account)
    : m.source.blend(loan.source.name);
}

export const protocolOf = ({ source }: Loan): string =>
  source.protocol === 'xoxno' ? 'XOXNO' : 'Blend';

/** Blend's own page. It also shows the loans that Safer does not read, such as those of v2. */
export const BLEND = 'https://mainnet.blend.capital/dashboard/';

/** Where to act on a loan, for the networks whose pages we know. */
export function siteOf({ lookup }: Shown, { source }: Loan): string | null {
  if (lookup.network !== 'mainnet') return null;
  return source.protocol === 'xoxno'
    ? 'https://xoxno.com/'
    : `${BLEND}${source.pool === '' ? '' : `?poolId=${source.pool}`}`;
}

/** Whether whoever is here can sign for the loans on screen. Only testnet has anything to sign. */
export const canSign = ({ of, lookup }: Shown, wallet: State['wallet']): boolean =>
  lookup.network === 'testnet' && splitSubject(of).query === wallet?.address;

export const nameOf = ({ names }: Loan, asset: string): string => names[asset] ?? asset;
