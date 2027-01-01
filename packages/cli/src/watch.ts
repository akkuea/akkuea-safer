import {
  DAY,
  isDue,
  lookAfter,
  netFromText,
  paymentsOf,
  termsOf,
  type Look,
  type SafetyNet,
  type Testnet,
} from '@akkuea/safer-actions';
import { formatWad, mulDiv, rescale } from '@akkuea/safer-core';
import { alertsWith } from './alerts.ts';
import { keepLooking, type End, type LookOptions } from './look.ts';

/** Why there is nothing left to watch. */
const OVER: Partial<Record<Look['state'], string>> = {
  used: 'This safety net was already sent. Nothing is left to watch.',
  expired: 'This safety net has expired. The borrower can sign another.',
};
/** What a net that pays from the loan itself cannot do without. */
const NO_RESERVE =
  'the loan no longer holds enough of what it owes, or its health is too low for the protocol to take it';
const NOT_NOW: Partial<Record<Look['state'], string>> = {
  short: "the borrower's wallet does not hold enough to pay it",
  auction: 'its liquidation has begun, and this safety net was not signed for that',
  forged: 'the signature is not for this. Somebody changed it',
  refused: 'the protocol would refuse it now',
};

/** Every token of these protocols on testnet has seven decimals. */
const inTokens = (units: bigint) => formatWad(rescale(units, 7, 18, 'down'));

/** Where a limit is close, unless told otherwise: health has a twentieth left to lose. */
const closeTo = (limit: bigint) => mulDiv(limit, 105n, 100n, 'up');

/** How long a net still works, in words, once that is less than a day. */
function endingIn(expires: number, ledger: number): string | null {
  const left = expires - ledger;
  if (left <= 0 || left >= DAY) return null;
  const hours = Math.round((left * 24) / DAY);
  return hours === 0 ? 'less than an hour' : `about ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

export interface WatchOptions extends LookOptions {
  /** Tell them when health is below this, though it is not time to pay yet. */
  readonly warn?: bigint | undefined;
}

/** A net that is still worth watching, and what to call it. */
interface Watched {
  readonly net: SafetyNet;
  /** What to call the loan in a line that anybody may read. */
  readonly name: string;
  /** What to call it in a message to whoever owes. */
  readonly subject: string;
  /** Tell them below this. */
  readonly close: bigint;
}

function toWatch(text: string, warn: bigint | undefined): Watched {
  const net = netFromText(text);
  const { loan } = termsOf(net.entry);
  const close = warn ?? closeTo(net.limit);
  if (close <= net.limit) {
    throw new Error(`the net already pays below ${formatWad(net.limit)}: warn above that`);
  }
  return loan.protocol === 'xoxno'
    ? {
        net,
        close,
        name: `XOXNO account ${loan.account}`,
        subject: `Your XOXNO account ${loan.account}`,
      }
    : { net, close, name: 'a loan on Blend', subject: 'Your Blend loan' };
}

/** What a net will do, in words. */
function planOf({ net, name }: Watched): string {
  const { expires, from } = termsOf(net.entry);
  const source = from === 'loan' ? ' with collateral of the loan itself' : '';
  const [all = '', ...less] = paymentsOf(net).map(({ entry }) => inTokens(termsOf(entry).units));
  const orLess = less.length === 0 ? '' : `, or ${less.join(' or ')} if the wallet holds less`;
  return `Watching ${name} on testnet. It repays ${all}${source} when health is below ${formatWad(net.limit)}${orLess}, until ledger ${expires}.`;
}

/**
 * Looks at loans again and again, and sends a safety net when health falls below its limit. Returns what
 * happened in the end, when nothing is left to watch. With `once` it says whether each net would work. An
 * alert never holds back a payment: the payment goes first.
 *
 * Several nets of one loan are steps: it looks at the one with the highest limit first, and reads health again
 * before the next. So one that already brought the loan back keeps the next one for another day.
 */
export async function watch(
  testnet: Pick<Testnet, 'reads' | 'rehearse' | 'sendNet'>,
  texts: readonly string[],
  { warn, ...options }: WatchOptions,
): Promise<End> {
  const { say, tell, once = false } = options;
  let left = texts
    .map((text) => toWatch(text, warn))
    .toSorted((a, b) => (a.net.limit > b.net.limit ? -1 : 1));
  const [first] = left;
  if (!first) throw new Error('say which safety net to watch');
  const alerts = alertsWith(tell, say);

  const plan = left.map(planOf).join('\n');
  say(plan);
  // So that they know today, and not on the bad day, whether the messages arrive.
  if (tell && !once && (await alerts.tell('start', plan))) {
    say(
      `Alerts work. The next one is when health is below ${formatWad(first.close, 3)}, or it pays.`,
    );
  }

  /** Looks at one net. Says how it went, and whether that was the last look. */
  const lookAt = async ({ net, subject, close }: Watched): Promise<End & { over: boolean }> => {
    const look = await lookAfter(testnet, net);
    const health = look.health === null ? 'none, nothing is owed' : formatWad(look.health, 4);
    if (look.state === 'sent') {
      const after = look.after === null ? 'nothing is owed any more' : formatWad(look.after, 4);
      const also = look.calledOff ? ' It called off a liquidation that had begun.' : '';
      const done = `Repaid ${inTokens(look.units)}. Health went from ${health} to ${after}.${also}\nhttps://stellar.expert/explorer/testnet/tx/${look.receipt.hash}`;
      const heard = await alerts.insist(`${subject}: ${done}\nThat safety net is used up now.`);
      return { ok: heard, text: done, over: true };
    }
    const end = OVER[look.state];
    if (end !== undefined) {
      // Whoever repeats this would hear it at every look, though nothing is left to do.
      const heard = once || (await alerts.insist(`${subject}: ${end}`));
      return { ok: heard && look.state === 'used', text: end, over: true };
    }
    const isOffset = termsOf(net.entry).from === 'loan';
    const problem =
      isOffset && (look.state === 'short' || look.state === 'refused')
        ? NO_RESERVE
        : NOT_NOW[look.state];
    // Two nets of one loan can be close, or fail, each for itself.
    const kind = `${look.state} ${net.entry}`;
    let heard = true;
    if (problem !== undefined) {
      heard = await alerts.tell(
        kind,
        `${subject}: its safety net would not pay now, because ${problem}. Health ${health}.`,
      );
    } else if (isDue(look.health, close)) {
      heard = await alerts.tell(
        kind,
        `${subject}: health is ${health}. Its safety net pays below ${formatWad(net.limit)}.`,
      );
    }
    // One that is repeated by something else would say so at every look.
    const ending = once
      ? null
      : endingIn(termsOf(net.entry).expires, (await testnet.reads.latestLedger()).sequence);
    if (ending !== null) {
      await alerts.tell(
        `ends ${net.entry}`,
        `${subject}: its safety net stops working in ${ending}. Sign another one if you still want it.`,
      );
    }
    const text = `Health ${health}${problem === undefined ? '' : `, but ${problem}`}`;
    return { ok: heard && problem === undefined, text, over: false };
  };

  const ends: End[] = [];
  return keepLooking(
    async () => {
      const now: End[] = [];
      for (const watched of left) {
        const { over, ...end } = await lookAt(watched);
        now.push(end);
        if (!over) continue;
        ends.push(end);
        left = left.filter((other) => other !== watched);
      }
      if (once || left.length === 0) {
        return {
          ok: (once ? now : ends).every(({ ok }) => ok),
          text: `${now.map(({ text }) => text).join('\n')}\n`,
        };
      }
      for (const text of new Set(now.map((end) => end.text))) say(text);
      return null;
    },
    left.length === 1 ? first.subject : 'Your loans',
    alerts,
    options,
  );
}
