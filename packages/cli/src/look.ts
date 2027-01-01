import { setTimeout as sleep } from 'node:timers/promises';
import type { Alerts, Tell } from './alerts.ts';

/** Looks that fail in a row before it is worth telling somebody. */
export const BLIND = 10;

/** How watching ended. */
export interface End {
  readonly text: string;
  /** Whether all is well. Whoever repeats this wants to hear when it is not. */
  readonly ok: boolean;
}

export interface LookOptions {
  /** Milliseconds between two looks. */
  readonly every: number;
  /** Takes each line of what happens. */
  readonly say: (line: string) => void;
  /** Look a single time, for whoever has something else that repeats it. */
  readonly once?: boolean;
  /** Tells a person what they would want to know while they are away. */
  readonly tell?: Tell | undefined;
}

/**
 * Looks again and again, until a look says that it is over. One that fails is not the end: the next may
 * work. A single look has to say how it went, so a failure is its result.
 */
export async function keepLooking(
  look: () => Promise<End | null>,
  subject: string,
  alerts: Alerts,
  { every, say, once = false }: LookOptions,
): Promise<End> {
  let failed = 0;
  for (;;) {
    try {
      const end = await look();
      if (end) return end;
      failed = 0;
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
