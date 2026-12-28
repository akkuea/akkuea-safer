import type { Failure, Loan, Lookup } from '../shared/loans.ts';
import { en, type Language, type Messages } from './messages.en.ts';
import { es } from './messages.es.ts';
import type { Plan } from './risk.ts';
import { EXAMPLE, type Route, type Subject } from './route.ts';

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
  /** How far the price of the loan on the start page fell, in thousandths. */
  readonly fall: number;
  /** What somebody is trying on one loan. */
  readonly trial: Trial;
  /** Change of each price in the scenario, in hundredths. */
  readonly scenario: Readonly<Record<string, number>>;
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

export const nameOf = ({ names }: Loan, asset: string): string => names[asset] ?? asset;
