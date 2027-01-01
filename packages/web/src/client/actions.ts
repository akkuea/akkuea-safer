import { parseWad } from '@akkuea/safer-core';
import type { ValuedLoan } from '../shared/loans.ts';
import { parseQuery, queryText } from '../shared/query.ts';
import { toShown } from './format.ts';
import {
  decimalsOf,
  levelOf,
  mostFor,
  planFor,
  planFrom,
  planIn,
  sideOf,
  type Plan,
} from './risk.ts';
import { hrefOf, type Route } from './route.ts';
import { firstWish, noTrial, shownOf, type State, type Trial } from './state.ts';
import { fallOf } from './views/scenario.ts';

/** What a press or a change on the page does to the state. Pure, so that tests need no browser. */
export function act(state: State, action: string, value: string): State {
  switch (action) {
    case 'language':
      return { ...state, language: state.language === 'es' ? 'en' : 'es' };
    case 'theme':
      return { ...state, dark: !state.dark };
    case 'asset':
      return withTrial(state, () => ({ asset: value, move: 0 }));
    case 'plan-kind':
    case 'plan-market':
    case 'plan-goal':
      return withTrial(byAmount(state), (loan, plan) => ({
        plan: replan(loan, plan, action, value),
      }));
    case 'fall-together': {
      const shown = shownOf(state);
      return shown ? { ...state, scenario: fallOf(shown, Number(value)) } : state;
    }
    case 'net-limit':
      return towards({ ...state, wish: { ...state.wish, limit: BigInt(value) } });
    case 'net-goal':
      return towards({ ...state, wish: { ...state.wish, goal: BigInt(value) } });
    case 'net-from':
      return towards({
        ...state,
        wish: { ...state.wish, from: value === 'loan' ? 'loan' : 'wallet' },
      });
    // The loan opens with what the net on screen said, to sign it again.
    case 'net-renew': {
      const look = state.watched?.look;
      if (!look) return state;
      const { limit, from, market, amount } = look;
      const plan: Plan = { kind: 'repay', market, amount };
      return { ...state, wish: { ...firstWish, limit, from }, carried: plan };
    }
    case 'net-days':
      return { ...state, wish: { ...state.wish, days: Number(value) } };
    case 'net-steps':
      return { ...state, wish: { ...state.wish, twice: value === 'two' } };
    case 'net-half':
      return { ...state, wish: { ...state.wish, half: value === 'yes' } };
    default:
      return state;
  }
}

/** What typing in a field, or dragging a slider, does to the state. */
export function input(state: State, field: string, value: string): State {
  if (field.startsWith('scenario-')) {
    const asset = field.slice('scenario-'.length);
    return { ...state, scenario: { ...state.scenario, [asset]: Number(value) } };
  }
  switch (field) {
    case 'query':
      return { ...state, search: { ...state.search, text: value } };
    case 'move':
      return withTrial(state, () => ({ move: Number(value) }));
    case 'amount':
      return withTrial(byAmount(state), (loan, plan) => {
        const typed = parseAmount(value);
        return typed === null ? {} : { plan: atMost(loan, plan, typed) };
      });
    case 'amount-slider':
      return withTrial(byAmount(state), (loan, plan) => ({
        plan: atMost(loan, plan, (mostFor(loan.position, plan) * BigInt(value)) / 1000n),
      }));
    default:
      return state;
  }
}

/** Where a search leads, or the state that says what is wrong with it. */
export function search(state: State): { state: State; to?: string } {
  const query = parseQuery(state.search.text);
  if (!query) return { state: { ...state, search: { ...state.search, invalid: true } } };
  return {
    state: { ...state, search: { text: '', invalid: false } },
    to: hrefOf({ page: 'tower', of: queryText(query) }),
  };
}

/** Moves to another page. What somebody was trying on a loan does not follow them to another. */
export function visit(state: State, route: Route): State {
  const isSameAddress = 'of' in route && 'of' in state.route && route.of === state.route.of;
  return {
    ...state,
    route,
    trial: route.page === 'loan' ? { ...noTrial, plan: state.carried } : noTrial,
    carried: null,
    work: null,
    check: null,
    rehearsal: null,
    watched:
      route.page === 'net'
        ? {
            net: route.net,
            look: null,
            then: route.then ? { net: route.then, look: null } : null,
            lookedAt: 0,
            busy: true,
            problem: null,
            misuse: null,
            copied: null,
          }
        : null,
    search: { ...state.search, invalid: false },
    scenario: isSameAddress ? state.scenario : {},
  };
}

export function openLoan(state: State): ValuedLoan | null {
  const { route } = state;
  if (route.page !== 'loan') return null;
  const loan = shownOf(state)?.lookup.loans.find(({ id }) => id === route.loan);
  return loan?.status === 'valued' && levelOf(loan) !== 'none' ? loan : null;
}

function withTrial(state: State, change: (loan: ValuedLoan, plan: Plan) => Partial<Trial>): State {
  const loan = openLoan(state);
  const plan = loan && planIn(loan.position, state.trial.plan);
  if (!loan || !plan) return state;
  // What the contract said was about the plan before.
  return { ...state, rehearsal: null, trial: { ...state.trial, ...change(loan, plan) } };
}

/** The amount is what they choose now, and no longer what a goal takes. */
const byAmount = (state: State): State => ({ ...state, wish: { ...state.wish, goal: null } });

/** Makes the plan what takes health from the limit to the goal, when they chose one that is above it. */
function towards(state: State): State {
  const { limit, goal, from } = state.wish;
  if (goal === null) return state;
  if (goal <= limit) return byAmount(state);
  return withTrial(state, ({ position }, plan) => ({
    plan: planFrom(position, plan, limit, goal, from),
  }));
}

function replan({ position }: ValuedLoan, plan: Plan, action: string, value: string): Plan {
  if (action === 'plan-goal') return planFor(position, plan, BigInt(value));
  const kind = action === 'plan-kind' ? (value === 'add' ? 'add' : 'repay') : plan.kind;
  const market = action === 'plan-market' ? value : sideOf(position, kind)[0]?.market;
  return market === undefined ? plan : planFor(position, { kind, market });
}

function atMost({ position }: ValuedLoan, plan: Plan, wanted: bigint): Plan {
  const leg = sideOf(position, plan.kind).find(({ market }) => market === plan.market);
  const most = mostFor(position, plan);
  // The whole debt can have more decimals than the page shows. Repaying it all still means all.
  const amount = wanted >= most || !leg ? most : toShown(wanted, decimalsOf(leg), 'down');
  return { ...plan, amount };
}

/** Reads an amount with a comma or a point for its decimals, or `null` while it is not one. */
export function parseAmount(text: string): bigint | null {
  const typed = text
    .trim()
    .replace(/,(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  if (typed === '') return 0n;
  const match = /^(\d{0,20})\.?(\d{0,18})$/.exec(typed);
  if (!match) return null;
  const [, whole = '', decimals = ''] = match;
  return parseWad(`${whole === '' ? '0' : whole}${decimals === '' ? '' : `.${decimals}`}`);
}
