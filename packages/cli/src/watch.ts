import { setTimeout as sleep } from 'node:timers/promises';
import {
  lookAfter,
  netFromText,
  paymentsOf,
  termsOf,
  type Look,
  type Testnet,
} from '@akkuea/safer-actions';
import { formatWad, rescale } from '@akkuea/safer-core';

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

/** Every token of these protocols on testnet has seven decimals. */
const inTokens = (units: bigint) => formatWad(rescale(units, 7, 18, 'down'));

/** How watching ended. */
export interface End {
  readonly text: string;
  /** Whether the loan was looked after, or is still. Whoever repeats this wants to hear when it is not. */
  readonly ok: boolean;
}

/**
 * Looks at a loan again and again, and sends its safety net when health falls below the limit. Returns
 * what happened in the end. A look that fails is not the end: the next one may work. With `once` it looks
 * a single time, for whoever has something else that repeats it, and says whether the net would work.
 */
export async function watch(
  testnet: Pick<Testnet, 'reads' | 'rehearse' | 'sendNet'>,
  text: string,
  { every, say, once = false }: { every: number; say: (line: string) => void; once?: boolean },
): Promise<End> {
  const net = netFromText(text);
  const { loan, expires } = termsOf(net.entry);
  const name = loan.protocol === 'xoxno' ? `XOXNO account ${loan.account}` : 'a loan on Blend';
  const [all = '', ...less] = paymentsOf(net).map(({ entry }) => inTokens(termsOf(entry).units));
  const orLess = less.length === 0 ? '' : `, or ${less.join(' or ')} if the wallet holds less`;
  say(
    `Watching ${name} on testnet. It repays ${all} when health is below ${formatWad(net.limit)}${orLess}, until ledger ${expires}.`,
  );
  for (;;) {
    try {
      const look = await lookAfter(testnet, net);
      const health = look.health === null ? 'none, nothing is owed' : formatWad(look.health, 4);
      if (look.state === 'sent') {
        const after = look.after === null ? 'nothing is owed any more' : formatWad(look.after, 4);
        const also = look.calledOff ? ' It called off a liquidation that had begun.' : '';
        return {
          ok: true,
          text: `Repaid ${inTokens(look.units)}. Health went from ${health} to ${after}.${also}\nhttps://stellar.expert/explorer/testnet/tx/${look.receipt.hash}\n`,
        };
      }
      const end = OVER[look.state];
      if (end !== undefined) return { ok: look.state === 'used', text: `${end}\n` };
      const problem = NOT_NOW[look.state];
      const line = `Health ${health}${problem === undefined ? '' : `, but ${problem}`}`;
      if (once) return { ok: problem === undefined, text: `${line}\n` };
      say(line);
    } catch (error) {
      if (once) throw error;
      say(`Could not look: ${error instanceof Error ? error.message : String(error)}`);
    }
    await sleep(every);
  }
}
