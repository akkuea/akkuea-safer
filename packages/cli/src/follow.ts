import { formatWad, healthFactor, WAD } from '@akkuea/safer-core';
import { alertsWith } from './alerts.ts';
import { keepLooking, type End, type LookOptions } from './look.ts';
import { limits, remedies, type ReportInput } from './report.ts';

export interface FollowOptions extends LookOptions {
  /** Tell them when health is below this. */
  readonly warn: bigint;
  /** What to call the loan in a message to whoever owes. */
  readonly subject: string;
}

/**
 * Looks at a loan again and again and signs nothing, so it is for real loans too. Tells its owner when
 * health is low, with what would end the loan and what would fix it. What it says otherwise is for
 * anybody to read, so it leaves out whose loan it is.
 */
export function follow(
  read: () => Promise<Omit<ReportInput, 'title'>>,
  { warn, subject, ...options }: FollowOptions,
): Promise<End> {
  const { say, tell, once = false } = options;
  const alerts = alertsWith(tell, say);
  const line = formatWad(warn, 4);
  let begun = once;

  return keepLooking(
    async () => {
      const input = await read();
      const health = healthFactor(input.account.position);
      const shown = health === null ? 'none, nothing is owed' : formatWad(health, 4);
      const low = health !== null && health < warn;
      if (!once) say(`Health ${shown}`);
      if (!begun) {
        // So that they know today, and not on the bad day, whether the messages arrive.
        const hello = `${subject}: health is ${shown}. You will hear when it is below ${line}.`;
        if (tell && (await alerts.tell('start', hello))) say('Alerts work.');
        begun = true;
      }
      let heard = true;
      if (low) {
        const late = health < WAD;
        const now = late ? 'anyone can liquidate it now' : `below ${line}`;
        const message = [`${subject}: health is ${shown}, ${now}.`, limits(input), remedies(input)];
        // Each twentieth further down is news, though they heard an hour ago that it was low.
        const kind = late ? 'late' : `low ${(health * 20n) / WAD}`;
        heard = await alerts.tell(kind, message.filter((part) => part !== '').join('\n'));
      }
      return once ? { ok: heard && !low, text: `Health ${shown}\n` } : null;
    },
    subject,
    alerts,
    options,
  );
}
