import { formatWad, healthFactor, WAD } from '@akkuea/safer-core';
import { alertsWith } from './alerts.ts';
import { BLIND, keepLooking, type End, type LookOptions } from './look.ts';
import { limits, remedies, type ReportInput } from './report.ts';

export interface FollowOptions extends LookOptions {
  /** Tell them when health is below this. */
  readonly warn: bigint;
  /** What to call whatever it follows in a message to whoever owes. */
  readonly subject: string;
}

/** One loan, as it was read now. */
export interface Followed {
  /** What tells it from the others of the same person. */
  readonly id: string;
  /** What to call it in a message to whoever owes. */
  readonly subject: string;
  /** `null` when the protocol has no price for something in it. */
  readonly loan: Omit<ReportInput, 'title'> | null;
}

/** The loans that there are now, and how many more were not read because there are too many. */
export interface Reading {
  readonly loans: readonly Followed[];
  readonly leftOut?: number;
}

const healthIn = ({ loan }: Followed) => loan && healthFactor(loan.account.position);

function shownOf(followed: Followed): string {
  if (!followed.loan) return 'unknown, because the protocol has no price for something in it';
  const health = healthIn(followed);
  return health === null ? 'none, nothing is owed' : formatWad(health, 4);
}

/**
 * Looks at loans again and again and signs nothing, so it is for real loans too. Tells their owner when the
 * health of one is low, with what would end it and what would fix it. What it says otherwise is for anybody to
 * read, so it leaves out whose loans they are. `read` says each time which loans there are, so one that is opened
 * later counts too.
 */
export function follow(
  read: () => Promise<Reading>,
  { warn, subject: whole, ...options }: FollowOptions,
): Promise<End> {
  const { say, tell, once = false } = options;
  const alerts = alertsWith(tell, say);
  const line = formatWad(warn, 4);
  let begun = once;
  /** How many looks in a row found no health, by loan. */
  const unknown = new Map<string, number>();

  const greet = ({ loans, leftOut = 0 }: Reading): string => {
    const each = loans.map((one) => `${one.subject}: health is ${shownOf(one)}.`);
    if (loans.length === 0) each.push(`${whole}: there are none now.`);
    if (leftOut > 0) each.push(`${leftOut} more are not watched, because there are too many.`);
    return `${each.join('\n')} You will hear when ${loans.length === 1 ? 'it' : 'one'} is below ${line}.`;
  };

  /** Tells them about a loan if its health is low, or unknown for a while. */
  const check = async (one: Followed): Promise<{ low: boolean; heard: boolean }> => {
    const { id, subject, loan } = one;
    if (!loan) {
      const looks = (unknown.get(id) ?? 0) + 1;
      unknown.set(id, looks);
      if (!once && looks < BLIND) return { low: false, heard: true };
      return {
        low: true,
        heard: await alerts.tell(`${id} unknown`, `${subject}: health is ${shownOf(one)}.`),
      };
    }
    unknown.delete(id);
    const health = healthIn(one);
    if (health === null || health >= warn) return { low: false, heard: true };
    const late = health < WAD;
    const now = late ? 'anyone can liquidate it now' : `below ${line}`;
    const message = [
      `${subject}: health is ${shownOf(one)}, ${now}.`,
      limits(loan),
      remedies(loan),
    ];
    // Each twentieth further down is news, though they heard an hour ago that it was low.
    const kind = `${id} ${late ? 'late' : (health * 20n) / WAD}`;
    return {
      low: true,
      heard: await alerts.tell(kind, message.filter((part) => part !== '').join('\n')),
    };
  };

  return keepLooking(
    async () => {
      const reading = await read();
      const { loans, leftOut = 0 } = reading;
      const more = leftOut > 0 ? `, and ${leftOut} not read` : '';
      const text =
        loans.length === 0 ? 'No loans' : `Health ${loans.map(shownOf).join('; ')}${more}`;
      if (!once) say(text);
      if (!begun) {
        // So that they know today, and not on the bad day, whether the messages arrive.
        if (tell && (await alerts.tell('start', greet(reading)))) say('Alerts work.');
        begun = true;
      }
      const checks: Awaited<ReturnType<typeof check>>[] = [];
      for (const one of loans) checks.push(await check(one));
      const ok = checks.every(({ low, heard }) => heard && !low);
      return once ? { ok, text: `${text}\n` } : null;
    },
    whole,
    alerts,
    options,
  );
}
