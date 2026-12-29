import {
  callFor,
  DAY,
  lookAfter,
  NetError,
  netFromText,
  netToText,
  nextPracticeStep,
  SendError,
  signNet,
  signTransaction,
  termsOf,
  type LoanId,
  type Payment,
  type Testnet,
} from '@akkuea/safer-actions';
import { rescale } from '@akkuea/safer-core';
import { anyLedger, decode, readTokenNames, shorten, type View } from '@akkuea/safer-soroban';
import { StrKey } from '@stellar/stellar-sdk';
import { loanIdOf, type Ask, type Answers } from '../shared/testnet.ts';

/** Does what the pages ask for on testnet. Throws {@link InvalidAsk} or {@link RefusedAsk}. */
export type Desk = (ask: unknown) => Promise<Answers[keyof Answers]>;

/** Not a question that the pages would ask. */
export class InvalidAsk extends Error {
  override readonly name = 'InvalidAsk';
}

/** The network or the protocol said no, and this is what it said. */
export class RefusedAsk extends Error {
  override readonly name = 'RefusedAsk';
}

/** A ledger closes about every five seconds. */
const LEDGER = 5;
const LONGEST_DAYS = 28;

export function createDesk(testnet: Testnet): Desk {
  const view = anyLedger(testnet.reads);

  const paymentOf = async (
    kind: Payment['kind'],
    { loan, owner, market, amount }: Extract<Ask, { do: 'pay' | 'net' }>,
  ): Promise<Payment> => {
    const decimals = await decimalsOf(view, assetOf(market));
    return { kind, loan, owner, market, units: rescale(amount, 18, decimals, 'up') };
  };

  const answer = async (ask: Ask): Promise<Answers[keyof Answers]> => {
    switch (ask.do) {
      case 'practice': {
        const next = await nextPracticeStep(testnet.reads, ask.protocol, ask.owner);
        if (next.step === 'done') return { step: 'done', loan: loanIdOf(next.loan) };
        if (next.step === 'fund') {
          await testnet.fund(ask.owner);
          return { step: 'fund' };
        }
        const wanted = next.step === 'trust' ? { trust: next.trust } : next.call;
        return { step: next.step, toSign: await testnet.prepare(ask.owner, wanted) };
      }
      case 'pay': {
        const call = await callFor(view, await paymentOf(ask.kind, ask));
        return testnet.prepare(ask.owner, call);
      }
      case 'net': {
        const call = await callFor(view, await paymentOf('repay', ask));
        return testnet.prepareNet(ask.owner, call, ask.days * DAY);
      }
      case 'seal': {
        const entry = await signNet(ask.unsigned, ask.signature);
        return { net: netToText({ limit: ask.limit, entry }) };
      }
      case 'send': {
        const { xdr, owner, signature } = ask;
        const signed = signature === null ? xdr : signTransaction(xdr, owner, signature);
        const { hash } = await testnet.submit(signed);
        return { hash };
      }
      case 'look': {
        const net = netFromText(ask.net);
        const terms = termsOf(net.entry);
        const [look, { sequence }, decimals, names] = await Promise.all([
          lookAfter(testnet, net, terms),
          testnet.reads.latestLedger(),
          decimalsOf(view, terms.asset),
          readTokenNames(view, [terms.asset]),
        ]);
        return {
          state: look.state,
          health: look.health,
          ...(look.state === 'sent' && { after: look.after, hash: look.receipt.hash }),
          limit: net.limit,
          owner: terms.owner,
          protocol: terms.loan.protocol,
          loan: loanIdOf(terms.loan),
          asset: names.get(terms.asset) ?? shorten(terms.asset),
          amount: rescale(terms.units, decimals, 18, 'down'),
          secondsLeft: Math.max(0, terms.expires - sequence) * LEDGER,
        };
      }
    }
  };

  return async (asked) => {
    const ask = readAsk(asked);
    try {
      return await answer(ask);
    } catch (error) {
      if (error instanceof NetError || error instanceof SendError) {
        throw new RefusedAsk(error.message, { cause: error });
      }
      throw error;
    }
  };
}

/** XOXNO writes a market as `hub1:C…`, and Blend as the asset alone. */
const assetOf = (market: string) => market.replace(/^hub\d+:/, '');

const decimalsOf = (view: View, asset: string) =>
  view({ contract: asset, method: 'decimals' }, decode.u32);

/** Takes nothing on trust: every part is checked, and what nobody asked for is left out. */
function readAsk(asked: unknown): Ask {
  const said = object(asked);
  const text = (name: string, pattern: RegExp): string => {
    const value = said[name];
    return typeof value === 'string' && pattern.test(value) ? value : invalid(name);
  };
  const amountOf = (name: string): bigint => {
    const value = said[name];
    return typeof value === 'bigint' && value > 0n && value < 10n ** 36n ? value : invalid(name);
  };
  const owner = () => {
    const value = text('owner', /^G[A-Z2-7]{55}$/);
    return StrKey.isValidEd25519PublicKey(value) ? value : invalid('owner');
  };
  const amount = () => ({
    loan: readLoanId(said['loan']),
    owner: owner(),
    market: text('market', /^(hub\d{1,9}:)?C[A-Z2-7]{55}$/),
    amount: amountOf('amount'),
  });

  switch (said['do']) {
    case 'practice':
      return {
        do: 'practice',
        protocol: said['protocol'] === 'blend' ? 'blend' : 'xoxno',
        owner: owner(),
      };
    case 'pay':
      return { do: 'pay', kind: said['kind'] === 'add' ? 'add' : 'repay', ...amount() };
    case 'net': {
      const { days } = said;
      if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > LONGEST_DAYS) {
        return invalid('days');
      }
      return { do: 'net', days, ...amount() };
    }
    case 'seal': {
      const { entry, expires, xdr, payload } = object(said['unsigned']);
      if (
        !isBase64(entry) ||
        !isBase64(xdr) ||
        !isBase64(payload) ||
        typeof expires !== 'number' ||
        !Number.isInteger(expires)
      ) {
        return invalid('unsigned');
      }
      return {
        do: 'seal',
        unsigned: { entry, expires, xdr, payload },
        signature: text('signature', BASE64),
        limit: amountOf('limit'),
      };
    }
    case 'send':
      return {
        do: 'send',
        xdr: text('xdr', BASE64),
        owner: owner(),
        signature: said['signature'] === null ? null : text('signature', BASE64),
      };
    case 'look':
      return { do: 'look', net: text('net', /^[\w.=-]+$/) };
    default:
      return invalid('do');
  }
}

function readLoanId(value: unknown): LoanId {
  const { protocol, account, pool } = object(value);
  if (protocol === 'xoxno' && typeof account === 'string' && /^\d{1,10}$/.test(account)) {
    return { protocol, account };
  }
  if (protocol === 'blend' && typeof pool === 'string' && StrKey.isValidContract(pool)) {
    return { protocol, pool };
  }
  return invalid('loan');
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const isBase64 = (value: unknown): value is string =>
  typeof value === 'string' && BASE64.test(value);

const object = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const invalid = (what: string): never => {
  throw new InvalidAsk(what);
};
