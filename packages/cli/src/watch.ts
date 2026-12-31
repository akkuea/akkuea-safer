import { setTimeout as sleep } from 'node:timers/promises';
import {
  isDue,
  lookAfter,
  netFromText,
  paymentsOf,
  termsOf,
  type Look,
  type Testnet,
} from '@akkuea/safer-actions';
import { formatWad, mulDiv, rescale } from '@akkuea/safer-core';
import { alertsWith, type Tell } from './alerts.ts';

/** Why there is nothing left to watch. */
const OVER: Partial<Record<Look['state'], string>> = {
  used: 'This safety net was already sent. Nothing is left to watch.',
  expired: 'This safety net has expired. The borrower can sign another.',
};
const NOT_NOW: Partial<Record<Look['state'], string>> = {
  short: "the borrower's wallet does not hold enough to pay it",
  auction: 'its liquidation has begun, and this safety net was not signed for that',
  forged: 'the signature is not for this. Somebody changed it',
  refused: 'the protocol would refuse it now',
};

/** Looks that fail in a row before it is worth telling somebody. */
const BLIND = 10;

/** Every token of these protocols on testnet has seven decimals. */
const inTokens = (units: bigint) => formatWad(rescale(units, 7, 18, 'down'));

/** Where a limit is close, unless told otherwise: health has a twentieth left to lose. */
const closeTo = (limit: bigint) => mulDiv(limit, 105n, 100n, 'up');

/** How watching ended. */
export interface End {
  readonly text: string;
  /** Whether the loan was looked after, or is still. Whoever repeats this wants to hear when it is not. */
  readonly ok: boolean;
}

export interface WatchOptions {
  /** Milliseconds between two looks. */
  readonly every: number;
  /** Takes each line of what happens. */
  readonly say: (line: string) => void;
  /** Look a single time, for whoever has something else that repeats it. */
  readonly once?: boolean;
  /** Tells a person what they would want to know while they are away. */
  readonly tell?: Tell | undefined;
  /** Tell them when health is below this, though it is not time to pay yet. */
  readonly warn?: bigint | undefined;
}

/**
 * Looks at a loan again and again, and sends its safety net when health falls below the limit. Returns
 * what happened in the end. A look that fails is not the end: the next one may work. With `once` it says
 * whether the net would work. An alert never holds back a payment: the payment goes first.
 */
export async function watch(
  testnet: Pick<Testnet, 'reads' | 'rehearse' | 'sendNet'>,
  text: string,
  { every, say, once = false, tell, warn }: WatchOptions,
): Promise<End> {
  const net = netFromText(text);
  const { loan, expires } = termsOf(net.entry);
  const close = warn ?? closeTo(net.limit);
  if (close <= net.limit) {
    throw new Error(`the net already pays below ${formatWad(net.limit)}: warn above that`);
  }
  const name = loan.protocol === 'xoxno' ? `XOXNO account ${loan.account}` : 'a loan on Blend';
  const subject =
    loan.protocol === 'xoxno' ? `Your XOXNO account ${loan.account}` : 'Your Blend loan';
  const [all = '', ...less] = paymentsOf(net).map(({ entry }) => inTokens(termsOf(entry).units));
  const orLess = less.length === 0 ? '' : `, or ${less.join(' or ')} if the wallet holds less`;
  const plan = `It repays ${all} when health is below ${formatWad(net.limit)}${orLess}, until ledger ${expires}.`;
  const alerts = alertsWith(tell, say);
  let failed = 0;

  say(`Watching ${name} on testnet. ${plan}`);
  // So that they know today, and not on the bad day, whether the messages arrive.
  if (tell && !once && (await alerts.tell('start', `Watching ${name} on testnet. ${plan}`))) {
    say(`Alerts work. The next one is when health is below ${formatWad(close, 3)}, or it pays.`);
  }
  for (;;) {
    try {
      const look = await lookAfter(testnet, net);
      failed = 0;
      const health = look.health === null ? 'none, nothing is owed' : formatWad(look.health, 4);
      if (look.state === 'sent') {
        const after = look.after === null ? 'nothing is owed any more' : formatWad(look.after, 4);
        const also = look.calledOff ? ' It called off a liquidation that had begun.' : '';
        const done = `Repaid ${inTokens(look.units)}. Health went from ${health} to ${after}.${also}\nhttps://stellar.expert/explorer/testnet/tx/${look.receipt.hash}`;
        const heard = await alerts.insist(`${subject}: ${done}\nIt has no safety net now.`);
        return { ok: heard, text: `${done}\n` };
      }
      const end = OVER[look.state];
      if (end !== undefined) {
        // Whoever repeats this would hear it at every look, though nothing is left to do.
        const heard = once || (await alerts.insist(`${subject}: ${end}`));
        return { ok: heard && look.state === 'used', text: `${end}\n` };
      }
      const problem = NOT_NOW[look.state];
      const line = `Health ${health}${problem === undefined ? '' : `, but ${problem}`}`;
      if (!once) say(line);
      let heard = true;
      if (problem !== undefined) {
        heard = await alerts.tell(
          look.state,
          `${subject}: its safety net would not pay now, because ${problem}. Health ${health}.`,
        );
      } else if (isDue(look.health, close)) {
        heard = await alerts.tell(
          'close',
          `${subject}: health is ${health}. Its safety net pays below ${formatWad(net.limit)}.`,
        );
      }
      if (once) return { ok: heard && problem === undefined, text: `${line}\n` };
    } catch (error) {
      if (once) throw error;
      say(`Could not look: ${error instanceof Error ? error.message : String(error)}`);
      failed += 1;
      if (failed >= BLIND) {
        await alerts.tell(
          'blind',
          `${subject}: the last ${failed} looks failed, so nobody may be watching it from here.`,
        );
      }
    }
    await sleep(every);
  }
}
