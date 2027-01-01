import {
  callFor,
  checkNet,
  checkOffset,
  DAY,
  FALLEN,
  fallOf,
  lookAfter,
  lowestOf,
  makeNet,
  MOST_AMOUNTS,
  NetError,
  netFromText,
  netToText,
  paymentsOf,
  nextPracticeStep,
  SendError,
  settlementOf,
  signNet,
  signTransaction,
  termsOf,
  type Payment,
  type Testnet,
  type UnsignedNet,
} from '@akkuea/safer-actions';
import { rescale } from '@akkuea/safer-core';
import { anyLedger, decode, readTokenNames, shorten, type View } from '@akkuea/safer-soroban';
import { StrKey } from '@stellar/stellar-sdk';
import { assetOf, invalid, object, readAmount, readLoanId, readMarket } from './asks.ts';
import { COPIES, loanIdOf, type Ask, type Answers } from '../shared/testnet.ts';

/** Does what the pages ask for on testnet. Throws an `InvalidAsk` or a {@link RefusedAsk}. */
export type Desk = (ask: unknown) => Promise<Answers[keyof Answers]>;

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
    return {
      kind,
      loan,
      owner,
      market,
      units: rescale(amount, 18, decimals, kind === 'offset' ? 'down' : 'up'),
    };
  };

  const answer = async (ask: Ask): Promise<Answers[keyof Answers]> => {
    switch (ask.do) {
      case 'practice': {
        const next = await nextPracticeStep(testnet.reads, ask.protocol, ask.owner, ask.like);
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
        const payment = await paymentOf(ask.fromLoan ? 'offset' : 'repay', ask);
        if (ask.fromLoan) await checkOffset(testnet.reads, ask, ask.fromLoan.limit);
        const call = await callFor(view, payment);
        const half = payment.units / 2n;
        return testnet.prepareNet(
          ask.owner,
          call,
          ask.days * DAY,
          ask.half && half > 0n ? [half] : [],
        );
      }
      case 'seal': {
        const { unsigned, signatures, limit } = ask;
        const signed = await Promise.all(
          unsigned.map((part, index) => signNet(part, signatures[index] ?? '')),
        );
        return { net: netToText(makeNet(limit, signed)) };
      }
      case 'fall': {
        const fall = await fallOf(testnet.reads, ask.loan, ask.owner);
        if (!fall) throw new RefusedAsk('this loan has no more room to fall');
        return testnet.prepare(ask.owner, fall.call);
      }
      case 'settle': {
        const call = await settlementOf(testnet.reads, ask.loan, ask.owner);
        if (!call) throw new RefusedAsk('there is nothing left to give back');
        return testnet.prepare(ask.owner, call);
      }
      case 'cancel':
        return testnet.prepareCancel(netFromText(ask.net).entry);
      case 'drop': {
        const { hash } = await testnet.sendCancel(await signNet(ask.unsigned, ask.signature));
        return { hash };
      }
      case 'send': {
        const { xdr, owner, signature } = ask;
        const signed = signature === null ? xdr : signTransaction(xdr, owner, signature);
        const { hash } = await testnet.submit(signed);
        return { hash };
      }
      case 'misuse':
        return testnet.misuse(netFromText(ask.net).entry);
      case 'look': {
        const net = netFromText(ask.net);
        const terms = checkNet(net);
        const [look, { sequence }, decimals, names] = await Promise.all([
          lookAfter(testnet, net, terms),
          testnet.reads.latestLedger(),
          decimalsOf(view, terms.asset),
          readTokenNames(view, [terms.asset]),
        ]);
        const [all = 0n, ...less] = paymentsOf(net).map(({ entry }) => termsOf(entry).units);
        const pays = 'units' in look ? look.units : all;
        const inTokens = (units: bigint) => rescale(units, decimals, 18, 'down');
        const isOpen = look.state !== 'sent' && look.state !== 'used' && look.state !== 'expired';
        const offset = { ...terms, amount: inTokens(all) };
        return {
          state: look.state,
          health: look.health,
          ...(look.state === 'sent' && {
            after: look.after,
            hash: look.receipt.hash,
            calledOff: look.calledOff,
          }),
          stopsAuction: net.auction !== undefined,
          canFall:
            look.health !== null &&
            look.health > FALLEN[terms.loan.protocol] &&
            net.limit > FALLEN[terms.loan.protocol],
          limit: net.limit,
          owner: terms.owner,
          protocol: terms.loan.protocol,
          loan: loanIdOf(terms.loan),
          asset: names.get(terms.asset) ?? shorten(terms.asset),
          market: terms.market,
          amount: inTokens(look.state === 'sent' ? pays : all),
          orElse: less.map(inTokens),
          from: terms.from,
          ...(terms.from === 'loan' && isOpen && { lowest: await lowestOf(testnet.reads, offset) }),
          holdsLess: pays < all,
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

const decimalsOf = (view: View, asset: string) =>
  view({ contract: asset, method: 'decimals' }, decode.u32);

/** Takes nothing on trust: every part is checked, and what nobody asked for is left out. */
function readAsk(asked: unknown): Ask {
  const said = object(asked);
  const text = (name: string, pattern: RegExp): string => {
    const value = said[name];
    return typeof value === 'string' && pattern.test(value) ? value : invalid(name);
  };
  const owner = () => {
    const value = text('owner', /^G[A-Z2-7]{55}$/);
    return StrKey.isValidEd25519PublicKey(value) ? value : invalid('owner');
  };
  const amount = () => ({
    loan: readLoanId(said['loan']),
    owner: owner(),
    market: readMarket(said['market']),
    amount: readAmount(said['amount']),
  });

  switch (said['do']) {
    case 'practice': {
      const like = said['like'] === undefined ? undefined : readAmount(said['like']);
      if (like !== undefined && (like < COPIES.lowest || like > COPIES.highest)) {
        return invalid('like');
      }
      return {
        do: 'practice',
        protocol: said['protocol'] === 'blend' ? 'blend' : 'xoxno',
        owner: owner(),
        ...(like !== undefined && { like }),
      };
    }
    case 'pay':
      return { do: 'pay', kind: said['kind'] === 'add' ? 'add' : 'repay', ...amount() };
    case 'net': {
      const { days } = said;
      if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > LONGEST_DAYS) {
        return invalid('days');
      }
      const fromLoan = said['fromLoan'] !== undefined && {
        fromLoan: { limit: readAmount(object(said['fromLoan'])['limit']) },
      };
      return { do: 'net', days, half: said['half'] === true, ...fromLoan, ...amount() };
    }
    case 'seal':
      return {
        do: 'seal',
        ...readParts(said['unsigned'], said['signatures']),
        limit: readAmount(said['limit']),
      };
    case 'fall':
      return { do: 'fall', loan: readLoanId(said['loan']), owner: owner() };
    case 'settle':
      return { do: 'settle', loan: readLoanId(said['loan']), owner: owner() };
    case 'cancel':
      return { do: 'cancel', net: text('net', NET) };
    case 'drop':
      return {
        do: 'drop',
        unsigned: readUnsigned(said['unsigned']),
        signature: text('signature', BASE64),
      };
    case 'send':
      return {
        do: 'send',
        xdr: text('xdr', BASE64),
        owner: owner(),
        signature: said['signature'] === null ? null : text('signature', BASE64),
      };
    case 'misuse':
      return { do: 'misuse', net: text('net', NET) };
    case 'look':
      return { do: 'look', net: text('net', NET) };
    default:
      return invalid('do');
  }
}

function readUnsigned(value: unknown): UnsignedNet {
  const { entry, expires, xdr, payload } = object(value);
  return isBase64(entry) && isBase64(xdr) && isBase64(payload) && Number.isInteger(expires)
    ? { entry, expires: Number(expires), xdr, payload }
    : invalid('unsigned');
}

/** Everything that there was to sign for a safety net, with a signature for each. */
function readParts(unsigned: unknown, signatures: unknown) {
  if (!Array.isArray(unsigned) || unsigned.length > 2 * MOST_AMOUNTS) return invalid('unsigned');
  return Array.isArray(signatures) &&
    signatures.length === unsigned.length &&
    signatures.every(isBase64)
    ? { unsigned: unsigned.map(readUnsigned), signatures }
    : invalid('signatures');
}

const NET = /^[\w.=-]+$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const isBase64 = (value: unknown): value is string =>
  typeof value === 'string' && BASE64.test(value);
